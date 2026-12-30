"""
A node takes every card a peer offers again, so a node that joins late gets all (#362).

1. An old card: INN refuses an article older than artcutoff, so artcutoff is 0 (no
   limit).
2. A card refused before, for example because its newsgroup did not exist yet: with
   remembertrash true, INN remembers the refused Message-ID and refuses it for good. So
   remembertrash is false.

node-b offers the cards to node-a with IHAVE, as a peer, from its own address.

Skipped by default. Run it with:
    uv run pytest tests/peering -m peering -v
"""

import json
import uuid
from datetime import UTC, datetime, timedelta
from email.utils import format_datetime

import pytest

from .nodes import NEWSGROUP, PeeringNodes

pytestmark = [
    pytest.mark.peering,
    pytest.mark.thread_unsafe,  # uses the nodes of the session
    pytest.mark.iterations(1),
]

NODE = "node-a"
PEER = "node-b"

# A small NNTP client, run with python3 inside node-b: it offers each article with IHAVE
# and prints INN's replies as JSON.
CLIENT = """
import json, socket, sys
conn = socket.create_connection(("node-a", 119), timeout=10)
file = conn.makefile("rwb")
replies = [file.readline().decode().strip()]
for message_id, article in json.loads(sys.argv[1]):
    file.write(f"IHAVE {message_id}\\r\\n".encode()); file.flush()
    reply = file.readline().decode().strip()
    replies.append(reply)
    if reply.startswith("335"):
        file.write(article.encode() + b".\\r\\n"); file.flush()
        replies.append(file.readline().decode().strip())
file.write(b"QUIT\\r\\n"); file.flush()
print(json.dumps(replies))
"""


def offer(nodes: PeeringNodes, message_id: str, article: str) -> list[str]:
    """node-b offers one article to node-a; returns INN's replies."""
    steps = json.dumps([[message_id, article]])
    result = nodes.exec(PEER, "python3", "-c", CLIENT, steps)
    replies = json.loads(result.stdout)
    assert "transit mode" in replies[0], (
        f"node-a does not see node-b as a peer: {replies}"
    )
    return replies


def card(message_id: str, group: str, days_old: int) -> str:
    date = datetime.now(UTC) - timedelta(days=days_old)
    return (
        f"Path: {PEER}!not-for-mail\r\nFrom: peering-test@{PEER}.invalid\r\n"
        f"Newsgroups: {group}\r\nSubject: a card from {days_old} days ago\r\n"
        f"Message-ID: {message_id}\r\nDate: {format_datetime(date, usegmt=True)}\r\n"
        f"\r\nMetadata that a node joining late must get.\r\n"
    )


def is_stored(nodes: PeeringNodes, message_id: str) -> bool:
    """Stored on node-a. A history line with /dev/null means only "seen, refused"."""
    return nodes.find(NODE, message_id) not in (None, "/dev/null")


def new_id(kind: str) -> str:
    return f"<{kind}-{uuid.uuid4().hex}@{PEER}.invalid>"


def test_a_peer_can_give_an_old_card(peering_nodes: PeeringNodes) -> None:
    message_id = new_id("old")
    replies = offer(
        peering_nodes, message_id, card(message_id, NEWSGROUP, days_old=400)
    )
    assert replies[-1].startswith("235"), f"the old card was refused: {replies}"
    assert is_stored(peering_nodes, message_id)


def test_a_card_refused_before_is_taken_later(peering_nodes: PeeringNodes) -> None:
    """The card comes before its newsgroup: refused. Once the newsgroup exists, a peer
    offers it again, and node-a takes it."""
    group = f"ome.seed{uuid.uuid4().hex[:8]}"
    message_id = new_id("early")
    article = card(message_id, group, days_old=1)

    first = offer(peering_nodes, message_id, article)
    assert not first[-1].startswith("235"), f"taken without its newsgroup: {first}"
    assert not is_stored(peering_nodes, message_id)

    peering_nodes.exec(NODE, "ctlinnd", "-t", "30", "newgroup", group)
    again = offer(peering_nodes, message_id, article)
    assert again[-1].startswith("235"), (
        f"refused again after the newsgroup came: {again}"
    )
    assert is_stored(peering_nodes, message_id)
