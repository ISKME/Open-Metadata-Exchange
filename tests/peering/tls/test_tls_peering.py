"""
Prove that three INN nodes peer over mutual TLS (#116, on by default since #531): the
real sidecar image (Dockerfile-stunnel), sharing the network of its node, and the NNTP
and sidecar config rendered from "tls": {"enabled": true} in node-*.json.

Skipped by default. Run it with:
    uv run pytest tests/peering/tls -m peering -v

What is proven:
  1. an article posted on one node arrives on both others;
  2. the traffic between the nodes is encrypted, while the plain leg between innfeed
     and its sidecar is readable (so the capture is known to work);
  3. the plain legs are closed to other containers, and so is feeding INN directly;
  4. a third party is refused: with a certificate nobody trusts, with no certificate,
     with the certificate of one peer but the name of another, with no name or an
     unknown name, and with plain NNTP on the TLS port;
  5. the same probe with a trusted certificate and the right name is let in (control);
  6. a sidecar connects to INN from a separate address for each peer, and innd
     knows each peer by that address;
  7. both containers of a node use the config rendered from its config.json;
  8. peering recovers by itself when Docker restarts an NNTP container (not through
     Compose), when it was down for a while, and when it restarts twice in a row: a
     small container holds the network of the node, so the sidecar never loses innd
     and never has to restart (#510).
"""

import re
import subprocess
import time
import uuid
from collections.abc import Callable

import pytest

from tests.peering.nodes import wait_for

from .helpers import (
    PLAIN_PORT,
    SIDECARS,
    TLS_NODES,
    TLS_PORT,
    TlsNodes,
    peer_number,
    peer_source,
)

pytestmark = [
    pytest.mark.peering,
    pytest.mark.thread_unsafe,  # all tests share the same nodes
    pytest.mark.iterations(1),
]

ARRIVAL_TIMEOUT = 90
# Longer than the 15 seconds after which the old watchdog had given up (#510).
DOWN_SECONDS = 40
# innd greets with 200 (posting allowed) or 201 (not allowed) when it accepts.
GREETING = re.compile(r"^20[01] ", re.MULTILINE)
# What INN answers when it lets a feeder send an article.
FEED_ANSWER = re.compile(r"^(335|235) ", re.MULTILINE)
PAIRS = [(s, r) for s in TLS_NODES for r in TLS_NODES if s != r]


def wait_for_article(
    nodes: TlsNodes, sender: str, receiver: str, message_id: str
) -> str:
    """The token of the article on the receiver, or a failure with the logs."""
    token = wait_for(lambda: nodes.find(receiver, message_id), ARRIVAL_TIMEOUT)
    if token is None:
        pytest.fail(
            f"Article {message_id} posted on {sender} did not arrive on {receiver} "
            f"within {ARRIVAL_TIMEOUT} s.\n\n{nodes.sidecar_diagnostics()}"
        )
    return token


@pytest.mark.parametrize(
    ("sender", "receiver"),
    PAIRS,
    ids=[f"{s[-1]}_to_{r[-1]}" for s, r in PAIRS],
)
def test_article_reaches_every_peer_over_tls(
    tls_nodes: TlsNodes, sender: str, receiver: str
) -> None:
    """An article from any node arrives on both others."""
    message_id = f"<tls-{uuid.uuid4().hex}@{sender}.invalid>"
    tls_nodes.post(sender, message_id, f"TLS round trip {sender} to {receiver}")

    token = wait_for_article(tls_nodes, sender, receiver, message_id)

    # Path is read right to left: the sender comes after the receiver. A peer may have
    # passed it on first, so the sender need not be the first hop.
    path = tls_nodes.header(receiver, token, "Path")
    assert path.startswith(f"{receiver}!"), f"Unexpected Path: {path}"
    assert sender in path.split("!"), f"{sender} is not in Path: {path}"


def test_traffic_between_nodes_is_encrypted(tls_nodes: TlsNodes) -> None:
    """Capture on node-a: plain on the loopback, unreadable on the network."""
    marker = f"TLSPROOF-{uuid.uuid4().hex}"
    message_id = f"<tls-sniff-{uuid.uuid4().hex}@node-a.invalid>"

    # Two captures, stopped by timeout. innfeed to its sidecar on the loopback (plain),
    # and the sidecar to the peers on eth0 (TLS).
    tls_nodes.run_in(
        "sniffer",
        "rm -f /tmp/plain.txt /tmp/tls.txt; "
        f"nohup timeout 60 tcpdump -l -A -n -i lo 'tcp port {PLAIN_PORT}' "
        ">/tmp/plain.txt 2>&1 & "
        f"nohup timeout 60 tcpdump -l -A -n -i eth0 'tcp port {TLS_PORT}' "
        ">/tmp/tls.txt 2>&1 & "
        "sleep 3",
    )
    tls_nodes.post("node-a", message_id, marker)
    for receiver in ("node-b", "node-c"):
        wait_for_article(tls_nodes, "node-a", receiver, message_id)
    tls_nodes.run_in("sniffer", "sleep 2")  # let tcpdump write the last packets

    plain = tls_nodes.run_in("sniffer", "cat /tmp/plain.txt")
    encrypted = tls_nodes.run_in("sniffer", "cat /tmp/tls.txt")

    assert marker in plain, (
        "The capture of the plain leg does not hold the article: the capture itself "
        f"does not work, so the result for the TLS leg proves nothing.\n{plain[-1500:]}"
    )
    assert f".{TLS_PORT}" in encrypted, (
        f"No packets on the TLS leg.\n{encrypted[-1500:]}"
    )
    assert marker not in encrypted, "The article is readable on the network."


@pytest.mark.parametrize("node", TLS_NODES)
def test_plain_legs_are_closed_to_other_containers(
    tls_nodes: TlsNodes, node: str
) -> None:
    """The ports where innfeed connects to its sidecar only exist on the loopback."""
    answer = tls_nodes.run_in(
        "intruder",
        f"nc -z -w 3 {node} {PLAIN_PORT} && echo OPEN || echo CLOSED; "
        f"printf 'IHAVE <intruder@test.invalid>\\r\\n' | nc -w 3 {node} {PLAIN_PORT}",
        timeout=30,
    )
    assert "CLOSED" in answer, f"Port {PLAIN_PORT} of {node} is open:\n{answer}"
    assert not FEED_ANSWER.search(answer), f"{node} lets a stranger feed it:\n{answer}"


@pytest.mark.parametrize("node", TLS_NODES)
def test_a_stranger_cannot_feed_inn_directly(tls_nodes: TlsNodes, node: str) -> None:
    """INN itself refuses a feeder it does not know, on port 119."""
    answer = tls_nodes.run_in(
        "intruder",
        f"printf 'IHAVE <intruder@test.invalid>\\r\\nQUIT\\r\\n' | nc -w 5 {node} 119",
        timeout=30,
    )
    assert not FEED_ANSWER.search(answer), f"{node} lets a stranger feed it:\n{answer}"


def test_trusted_certificate_with_its_own_name_is_let_in(tls_nodes: TlsNodes) -> None:
    """Control for the refusals below: the same probe, as node-a, towards node-b."""
    answer = tls_nodes.tls_probe("node-b", identity="node-a", servername="node-a")
    assert GREETING.search(answer), f"A trusted certificate was not let in:\n{answer}"


@pytest.mark.parametrize(
    ("description", "identity", "servername"),
    [
        ("a certificate nobody trusts, with a known name", "intruder", "node-a"),
        ("a certificate nobody trusts, without a name", "intruder", None),
        ("no certificate, with a known name", None, "node-a"),
        ("the certificate of node-a with the name of node-c", "node-a", "node-c"),
        ("the certificate of node-a, without a name", "node-a", None),
        ("the certificate of node-a, with an unknown name", "node-a", "unknown"),
    ],
)
def test_a_third_party_is_refused(
    tls_nodes: TlsNodes, description: str, identity: str | None, servername: str | None
) -> None:
    """To node-b: only the certificate of a peer, with that peer's name, gets in."""
    answer = tls_nodes.tls_probe("node-b", identity=identity, servername=servername)
    assert not GREETING.search(answer), f"Let in with {description}:\n{answer}"
    assert "alert" in answer, f"Expected a TLS alert for {description}:\n{answer}"


def test_plain_nntp_on_the_tls_port_is_refused(tls_nodes: TlsNodes) -> None:
    answer = tls_nodes.run_in(
        "intruder",
        f"printf 'DATE\\r\\nQUIT\\r\\n' | nc -w 5 node-b {TLS_PORT}",
        timeout=30,
    )
    assert not GREETING.search(answer), (
        f"Plain NNTP got through the TLS port:\n{answer}"
    )


def send_to_node_c(tls_nodes: TlsNodes) -> None:
    """One article from node-a and one from node-b, both arrived on node-c."""
    for sender in ("node-a", "node-b"):
        message_id = f"<tls-source-{uuid.uuid4().hex}@{sender}.invalid>"
        tls_nodes.post(sender, message_id, f"Source check from {sender}")
        wait_for_article(tls_nodes, sender, "node-c", message_id)


def test_a_sidecar_connects_to_inn_from_an_address_per_peer(
    tls_nodes: TlsNodes,
) -> None:
    """On node-c, node-a and node-b connect to INN from two different addresses."""
    send_to_node_c(tls_nodes)

    log = tls_nodes.compose("logs", "--no-color", "tls-c", check=False).stdout
    for sender in ("node-a", "node-b"):
        service = f"from-peer-{peer_number('node-c', sender)}"
        source = peer_source("node-c", sender)
        pattern = rf"Service \[{service}\] connected remote server from "
        pattern += re.escape(source)
        assert re.search(pattern, log), (
            f"No connection of {sender} to INN from {source} in the "
            f"log of tls-c:\n{log[-2000:]}"
        )


def test_inn_recognises_each_peer_by_its_own_address(tls_nodes: TlsNodes) -> None:
    """innd of node-c accepts node-a and node-b as peers, each from its own address."""
    send_to_node_c(tls_nodes)

    log = tls_nodes.compose("logs", "--no-color", "node-c", check=False).stdout
    for sender in ("node-a", "node-b"):
        source = peer_source("node-c", sender)
        pattern = rf"innd: {re.escape(source)} connected \d+ streaming allowed"
        assert re.search(pattern, log), (
            f"innd of node-c did not accept {sender} from {source}:\n{log[-2000:]}"
        )


@pytest.mark.parametrize(
    ("node", "sidecar"), list(zip(TLS_NODES, SIDECARS, strict=True))
)
def test_both_containers_use_the_config_rendered_from_config_json(
    tls_nodes: TlsNodes, node: str, sidecar: str
) -> None:
    """innfeed sends peer N to 127.0.2.N, where the sidecar serves [to-peer-N]."""
    innfeed = tls_nodes.exec(node, "cat", "/etc/news/innfeed.conf", check=False).stdout
    incoming = tls_nodes.exec(node, "cat", "/etc/news/incoming.conf", check=False)
    stunnel = tls_nodes.run_in(sidecar, "cat /etc/stunnel/stunnel.conf")
    peers = [peer for peer in TLS_NODES if peer != node]
    for peer in peers:
        number = peer_number(node, peer)
        assert f"ip-name: 127.0.2.{number}" in innfeed, innfeed[-1500:]
        assert f'hostname: "{peer_source(node, peer)}"' in incoming.stdout
        assert f"[to-peer-{number}]" in stunnel, stunnel
        assert f"accept = 127.0.2.{number}:{PLAIN_PORT}" in stunnel, stunnel
        assert f"sni = tls-in:{peer}" in stunnel, stunnel
        assert f"CAfile = /certs/{node}/peers/{peer}.crt" in stunnel, stunnel


def restart_count(nodes: TlsNodes, container: str) -> int:
    """How often Docker restarted a container by its restart policy."""
    result = subprocess.run(  # noqa: S603 - fixed arguments, no shell
        [nodes.docker, "inspect", "--format", "{{.RestartCount}}", container],
        capture_output=True, text=True, check=True, timeout=30,
    )  # fmt: skip
    return int(result.stdout.strip())


def count_in_logs(nodes: TlsNodes, service: str, pattern: str) -> int:
    """How often a pattern occurs in the logs of a service, over all its restarts."""
    logs = nodes.compose("logs", "--no-color", service, check=False).stdout
    return len(re.findall(pattern, logs))


def docker(nodes: TlsNodes, *args: str) -> None:
    """Run docker itself, not Compose: as Docker does after a crash."""
    subprocess.run(  # noqa: S603 - fixed arguments, no shell
        [nodes.docker, *args], capture_output=True, check=True, timeout=120,
    )  # fmt: skip


def assert_peering_recovers(nodes: TlsNodes, disturb: Callable[[str], None]) -> None:
    """Disturb the NNTP container of node-a, then show that a and b peer again.

    The sidecar tls-a must keep running: it shares the network of node-a-net, which
    does not change when node-a restarts.
    """
    node = nodes.compose("ps", "--quiet", "node-a").stdout.strip()
    sidecar = nodes.compose("ps", "--quiet", "tls-a").stdout.strip()
    sidecar_restarts = restart_count(nodes, sidecar)
    # innd of the receiver logs each connection of the sender's innfeed, from the
    # address of the sender. A new line after the disturbance: the link works again.
    links = {
        (sender, receiver): (
            rf"innd: {re.escape(peer_source(receiver, sender))} connected \d+ "
            "streaming allowed"
        )
        for sender, receiver in (("node-a", "node-b"), ("node-b", "node-a"))
    }
    seen = {
        (sender, receiver): count_in_logs(nodes, receiver, pattern)
        for (sender, receiver), pattern in links.items()
    }

    disturb(node)
    nodes.wait_ready("node-a")

    # Wait until innfeed is connected again in both directions before posting. An
    # article posted earlier goes to the backlog of innfeed, which sends it much later.
    for (sender, receiver), pattern in links.items():
        reconnected = wait_for(
            lambda r=receiver, p=pattern, n=seen[sender, receiver]: (
                True if count_in_logs(nodes, r, p) > n else None
            ),
            ARRIVAL_TIMEOUT,
        )
        assert reconnected, (
            f"innfeed on {sender} did not connect to {receiver} again.\n\n"
            f"{nodes.sidecar_diagnostics()}"
        )

    for sender, receiver in links:
        message_id = f"<tls-restart-{uuid.uuid4().hex}@{sender}.invalid>"
        nodes.post(sender, message_id, f"After a disturbance, from {sender}")
        wait_for_article(nodes, sender, receiver, message_id)

    assert restart_count(nodes, sidecar) == sidecar_restarts, (
        "The sidecar tls-a had to restart: it lost the network of node-a."
    )


def test_peering_survives_a_restart_of_the_nntp_container(tls_nodes: TlsNodes) -> None:
    """Restart node-a the way Docker does after a crash: not through Compose."""
    assert_peering_recovers(tls_nodes, lambda node: docker(tls_nodes, "restart", node))


def test_peering_recovers_after_the_nntp_container_was_down(
    tls_nodes: TlsNodes,
) -> None:
    """#510, case 1: node-a stays down for longer than 30 seconds, then starts again."""

    def stop_for_a_while(node: str) -> None:
        docker(tls_nodes, "stop", node)
        time.sleep(DOWN_SECONDS)
        docker(tls_nodes, "start", node)

    assert_peering_recovers(tls_nodes, stop_for_a_while)


def test_peering_recovers_after_two_restarts_in_a_row(tls_nodes: TlsNodes) -> None:
    """#510, case 2: node-a restarts again before innd listens after the first."""

    def restart_twice(node: str) -> None:
        docker(tls_nodes, "restart", node)
        docker(tls_nodes, "restart", node)

    assert_peering_recovers(tls_nodes, restart_twice)
