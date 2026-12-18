"""
Prove that the backlog for a peer that was down survives a power cut of the sender.

innfeed keeps the articles for an unreachable peer in memory, so a power cut of the
sender lost them (#308). The entrypoint flushes innfeed every OME_INNFEED_FLUSH_INTERVAL
seconds (300 in production, 15 in tests/peering/compose.yaml), which writes them to
disk. test_store_and_forward.py covers a short outage of the peer.

Skipped by default. Run it with:
    uv run pytest tests/peering -m peering -v
"""

import time
import uuid

import pytest

from .nodes import PeeringNodes, wait_for

pytestmark = [
    pytest.mark.peering,
    pytest.mark.thread_unsafe,  # stops and kills the nodes that the other tests share
    pytest.mark.iterations(1),  # one power cut is enough
]

SENDER = "node-a"
RECEIVER = "node-b"
FLUSH_INTERVAL = 15  # OME_INNFEED_FLUSH_INTERVAL in tests/peering/compose.yaml
STORE_TIMEOUT = 10  # seconds for a posted article to show up in the history
# A flush, a reconnect (at most 10 s in the test configs) and the delivery itself.
ARRIVAL_TIMEOUT = 2 * FLUSH_INTERVAL + 15


def post_while_receiver_is_down(nodes: PeeringNodes, kind: str) -> str:
    """Stop RECEIVER, post on SENDER, and return the Message-ID once it is stored."""
    nodes.stop(RECEIVER)
    message_id = f"<backlog-{kind}-{uuid.uuid4().hex}@{SENDER}.invalid>"
    nodes.post(SENDER, message_id, f"Backlog for {RECEIVER} ({kind})")
    assert wait_for(lambda: nodes.find(SENDER, message_id), STORE_TIMEOUT), (
        f"Article {message_id} was not stored on {SENDER}"
    )
    return message_id


def assert_arrives(nodes: PeeringNodes, message_id: str, after: str) -> None:
    if not wait_for(lambda: nodes.find(RECEIVER, message_id), ARRIVAL_TIMEOUT):
        pytest.fail(
            f"Article {message_id} did not reach {RECEIVER} within {ARRIVAL_TIMEOUT} s "
            f"after {after}: innfeed on {SENDER} kept it in memory.\n\n"
            f"{nodes.diagnostics(SENDER, RECEIVER)}"
        )


def test_backlog_survives_a_power_cut_of_the_sender(
    peering_nodes: PeeringNodes,
) -> None:
    """A flush wrote the backlog to disk, so a hard kill of the sender loses nothing."""
    try:
        message_id = post_while_receiver_is_down(peering_nodes, "power-cut")
        time.sleep(FLUSH_INTERVAL + 5)  # let one flush write the backlog to disk
        peering_nodes.kill(SENDER)
    finally:
        peering_nodes.start(RECEIVER)
        peering_nodes.start(SENDER)
    assert_arrives(peering_nodes, message_id, f"a power cut of {SENDER}")
