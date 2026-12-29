"""
A node that joins late gets the newsgroups and cards that were there before it (#362).

node-c is new: it was not running and node-a did not know it. The test does what an
admin does: add node-c to config.json of node-a and restart node-a. node-a then sends
everything it has to node-c (seed_peers.py): first while node-c is still down (it tries
again), then when it is up. innfeed cannot have brought these cards: they were posted
before node-c was a peer.

Skipped by default. Run it with:
    uv run pytest tests/peering -m peering -v
"""

import json
import uuid
from collections.abc import Iterator
from pathlib import Path

import pytest

from tools.ome_control.control import Signer, newgroup

from .nodes import INN_BIN, LATE_NODE, PeeringNodes, wait_for

pytestmark = [
    pytest.mark.peering,
    pytest.mark.thread_unsafe,  # restarts node-a with another config
    pytest.mark.iterations(1),
]

NODE = "node-a"
WAIT = 60  # seconds for a round of seeding: retry, newgroups, a pause, the cards


def config_of(nodes: PeeringNodes, node: str) -> Path:
    """The config file of this test run, next to the compose override of conftest.py."""
    return nodes.files[-1].parent / f"{node}.json"


def has_group(nodes: PeeringNodes, node: str, group: str) -> bool:
    active = nodes.exec(node, "cat", "/var/lib/news/active").stdout
    return any(line.split()[0] == group for line in active.splitlines() if line)


def is_stored(nodes: PeeringNodes, node: str, message_id: str) -> bool:
    return nodes.find(node, message_id) not in (None, "/dev/null")


def count_in(nodes: PeeringNodes, node: str, group: str) -> int:
    """How many cards the node stored in a newsgroup."""
    folder = "/var/spool/news/articles/" + group.replace(".", "/")
    files = nodes.exec(node, "find", folder, "-type", "f", check=False).stdout
    return len(files.split())


def post(nodes: PeeringNodes, group: str, subject: str) -> str:
    message_id = f"<seed-{uuid.uuid4().hex}@{NODE}.invalid>"
    article = (
        f"Newsgroups: {group}\nFrom: peering-test@{NODE}.invalid\nSubject: {subject}\n"
        f"Message-ID: {message_id}\n\nA card from before node-c joined.\n"
    )
    nodes.exec(NODE, "inews", "-h", input_text=article)
    assert wait_for(lambda: is_stored(nodes, NODE, message_id) or None, timeout=10)
    return message_id


def logs(nodes: PeeringNodes, node: str) -> str:
    return nodes.compose("logs", "--no-color", "--no-log-prefix", node).stdout


def tried(nodes: PeeringNodes, peer: str) -> bool:
    """node-a logged that it could not reach this peer yet (seed_peers.py)."""
    return any(
        "ome-seed: could not send" in line and f" to {peer} (" in line
        for line in logs(nodes, NODE).splitlines()
    )


def restart(nodes: PeeringNodes, node: str) -> None:
    nodes.compose("restart", node)
    nodes.wait_ready(node)


@pytest.fixture(scope="module")
def late(peering_nodes: PeeringNodes) -> Iterator[tuple[PeeringNodes, dict, Path]]:
    """node-a's config with node-c as a new peer. Afterwards: node-a as it was."""
    path = config_of(peering_nodes, NODE)
    original = path.read_text()
    config = json.loads(original)
    config["peers"].append({"name": LATE_NODE, "dns_name": LATE_NODE})
    try:
        yield peering_nodes, config, path
    finally:
        peering_nodes.compose("--profile", "late", "rm", "--force", "--stop", LATE_NODE,
                              check=False)  # fmt: skip
        path.write_text(original)
        restart(peering_nodes, NODE)


def test_a_node_that_joins_late_gets_everything(
    late: tuple[PeeringNodes, dict, Path], libraries: dict[str, Signer]
) -> None:
    nodes, config, path = late

    # Before node-c exists: a signed newsgroup with a card, a newsgroup made by hand.
    signed = f"ome.odisee.seed{uuid.uuid4().hex[:8]}"
    message = newgroup(libraries["odisee"], signed, "Odisee: seeding")
    nodes.compose("exec", "-T", "-u", "news", NODE, f"{INN_BIN}/rnews",
                  input_text=message)  # fmt: skip
    assert wait_for(lambda: has_group(nodes, NODE, signed) or None, timeout=30)
    card = post(nodes, signed, "In a signed newsgroup")
    by_hand = f"ome.seedhand{uuid.uuid4().hex[:8]}"
    nodes.exec(NODE, "ctlinnd", "-t", "30", "newgroup", by_hand)
    hand_card = post(nodes, by_hand, "In a newsgroup made by hand")

    # The admin adds node-c to node-a and restarts it, before node-c runs: node-a tries
    # and fails, then tries again.
    path.write_text(json.dumps(config, indent=4) + "\n")
    restart(nodes, NODE)
    assert wait_for(lambda: tried(nodes, LATE_NODE) or None, WAIT), logs(nodes, NODE)

    nodes.compose("--profile", "late", "up", "--detach", LATE_NODE)
    nodes.wait_ready(LATE_NODE)

    # node-c gets the signed newsgroup and its card.
    assert wait_for(lambda: is_stored(nodes, LATE_NODE, card) or None, WAIT), (
        f"the card did not reach node-c\n{logs(nodes, NODE)[-3000:]}"
    )
    assert has_group(nodes, LATE_NODE, signed)

    # The seeding runs as news, like innd, never as root: its files are owned by news.
    # It marks the round done only after innxmit ends, so the card can arrive first.
    def owner() -> str | None:
        marker = f"/var/lib/news/ome-seed/{LATE_NODE}"
        result = nodes.exec(NODE, "stat", "-c", "%U", marker, check=False)
        return result.stdout.strip() or None

    assert wait_for(owner, WAIT) == "news", logs(nodes, NODE)[-3000:]

    # A newsgroup made by hand has no newgroup message: not on node-c, nor its card.
    assert not has_group(nodes, LATE_NODE, by_hand)
    assert not is_stored(nodes, LATE_NODE, hand_card)

    # Once node-c's admin creates it, sending again by hand brings the card.
    nodes.exec(LATE_NODE, "ctlinnd", "-t", "30", "newgroup", by_hand)
    nodes.exec(NODE, "ome-seed", "--group-wait", "1", LATE_NODE)
    assert wait_for(lambda: is_stored(nodes, LATE_NODE, hand_card) or None, timeout=20)

    # Sending everything once more stores nothing twice. ome-seed runs as root here, as
    # in `docker compose exec`, and switches to news itself.
    nodes.exec(NODE, "ome-seed", "--group-wait", "1", LATE_NODE)
    owner = nodes.exec(NODE, "stat", "-c", "%U", f"/var/lib/news/ome-seed/{LATE_NODE}")
    assert owner.stdout.strip() == "news"
    assert count_in(nodes, LATE_NODE, signed) == 1
    assert count_in(nodes, LATE_NODE, by_hand) == 1


def test_ome_seed_refuses_an_unknown_peer(peering_nodes: PeeringNodes) -> None:
    result = peering_nodes.exec(NODE, "ome-seed", "nobody", check=False)
    assert result.returncode == 2
    assert "not a peer" in result.stderr
