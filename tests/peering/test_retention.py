"""
INN's cleanup never removes a card (#380), nor a newgroup message (#362).

Debian's expire.ctl removes every article after 90 days. A node sends the cards and the
newgroup messages again to a peer that joins late, so they must stay.

Skipped by default. Run it with:
    uv run pytest tests/peering -m peering -v
"""

import uuid

import pytest

from tools.ome_control.control import Signer, newgroup

from .nodes import INN_BIN, PeeringNodes, wait_for

pytestmark = [
    pytest.mark.peering,
    pytest.mark.thread_unsafe,  # cleans up on a node the other peering tests use
    pytest.mark.iterations(1),
]

NODE = "node-a"
EXPIRE_CTL = "/etc/news/expire.ctl"
TEN_YEARS = "3650"  # days
DEBIAN_RULE = "1:90:never"  # Keep at least 1 day, 90 by default


def post(nodes: PeeringNodes, group: str) -> str:
    """Make a newsgroup with one article, and return its storage token."""
    nodes.exec(NODE, "ctlinnd", "-t", "30", "newgroup", group)
    message_id = f"<{uuid.uuid4().hex}@{NODE}.invalid>"
    article = (
        f"Newsgroups: {group}\nFrom: test@{NODE}.invalid\nSubject: a card\n"
        f"Message-ID: {message_id}\n\nMetadata that must stay.\n"
    )
    nodes.exec(NODE, "inews", "-h", input_text=article)
    token = wait_for(lambda: nodes.find(NODE, message_id), timeout=10)
    assert token, "the article was not stored"
    return token


def clean_up(nodes: PeeringNodes) -> None:
    """INN's nightly cleanup (expireover, by news.daily), as if ten years later."""
    nodes.exec(
        NODE, "su", "news", "-s", "/bin/sh", "-c",
        f"{INN_BIN}/expireover -w {TEN_YEARS}",
    )  # fmt: skip


def is_stored(nodes: PeeringNodes, token: str) -> bool:
    return nodes.exec(NODE, f"{INN_BIN}/sm", "-q", token, check=False).returncode == 0


def test_an_old_article_survives_the_cleanup(peering_nodes: PeeringNodes) -> None:
    kept = post(peering_nodes, f"ome.retention{uuid.uuid4().hex[:8]}")
    clean_up(peering_nodes)
    assert is_stored(peering_nodes, kept)


def test_the_cleanup_removes_what_the_rules_say(peering_nodes: PeeringNodes) -> None:
    """The same cleanup does remove an article under Debian's rule: the test above
    does not pass because the cleanup did nothing."""
    group = f"ome.retention{uuid.uuid4().hex[:8]}"
    removed = post(peering_nodes, group)
    rules = peering_nodes.exec(NODE, "cat", EXPIRE_CTL).stdout
    with_debian_rule = f"{rules}{group}:A:{DEBIAN_RULE}\n"
    try:
        peering_nodes.exec(NODE, "tee", EXPIRE_CTL, input_text=with_debian_rule)
        clean_up(peering_nodes)
    finally:
        peering_nodes.exec(NODE, "tee", EXPIRE_CTL, input_text=rules)
    assert not is_stored(peering_nodes, removed)


def test_a_newgroup_message_survives_the_cleanup(
    peering_nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """INN keeps a newgroup message in control.newgroup; the cleanup leaves it."""
    group = f"ome.odisee.retention{uuid.uuid4().hex[:8]}"
    article = newgroup(libraries["odisee"], group, "Odisee: kept forever")
    message_id = next(
        line.split(" ", 1)[1]
        for line in article.splitlines()
        if line.startswith("Message-ID:")
    )
    peering_nodes.compose("exec", "-T", "-u", "news", NODE, f"{INN_BIN}/rnews",
                          input_text=article)  # fmt: skip
    token = wait_for(lambda: peering_nodes.find(NODE, message_id), timeout=10)
    assert token, "the newgroup message was not stored"
    clean_up(peering_nodes)
    assert is_stored(peering_nodes, token)
