"""
The parts of seed_peers.py (#362) that need no INN: where each peer is reached, which
articles go in each batch and in what order, and when a peer is due again.

The sending itself (innxmit) is tested with real nodes in tests/peering/test_seeding.py.
Here a fake innxmit stands in for a peer that stops answering.
"""

import importlib.util
import os
import sys
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
_spec = importlib.util.spec_from_file_location(
    "seed_peers", ROOT / "server_config" / "news_server" / "seed_peers.py"
)
assert _spec is not None
assert _spec.loader is not None
seed_peers = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = seed_peers  # dataclass looks its module up while it loads
_spec.loader.exec_module(seed_peers)

Peer = seed_peers.Peer
DAY = 86400


def article(spool: Path, name: str, mtime: float) -> Path:
    path = spool / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(f"Message-ID: <{name}@test.invalid>\n\nbody\n")
    os.utime(path, (mtime, mtime))
    return path


PLAIN = """
peer widget {
     ip-name: ome.widget.example
     port-number: 119
}

peer acme {
     ip-name: ome.acme.example
     port-number: 1119
}
"""

TLS = """
peer widget {
     # With TLS, innfeed talks plain NNTP to the stunnel sidecar of this node.
     ip-name: 127.0.2.1
     port-number: 11901
}
"""


def test_peers_are_reached_the_way_innfeed_does() -> None:
    assert seed_peers.read_peers(PLAIN) == [
        Peer("widget", "ome.widget.example", 119),
        Peer("acme", "ome.acme.example", 1119),
    ]


def test_peers_with_tls_go_through_the_sidecar() -> None:
    assert seed_peers.read_peers(TLS) == [Peer("widget", "127.0.2.1", 11901)]


def test_no_peers() -> None:
    assert seed_peers.read_peers("streaming: false\n") == []


def test_the_rendered_template_gives_the_peers() -> None:
    """The real innfeed.conf.j2, rendered with and without TLS, as the node does."""
    render = importlib.util.spec_from_file_location(
        "render_config", ROOT / "tools/docker_tools/j2_related/render_config.py"
    )
    assert render is not None
    assert render.loader is not None
    renderer = importlib.util.module_from_spec(render)
    render.loader.exec_module(renderer)
    template = ROOT / "server_config/news_server/etc/news/innfeed.conf.j2"
    peers = [
        {"name": "widget", "dns_name": "ome.widget.example"},
        {"name": "acme", "dns_name": "ome.acme.example", "port": 1119},
    ]
    # TLS is the default; plain NNTP only when config.json turns it off (development).
    plain = renderer.render(template, {"peers": peers, "tls": {"enabled": False}})
    tls = renderer.render(template, {"peers": peers})
    assert seed_peers.read_peers(plain) == [
        Peer("widget", "ome.widget.example", 119),
        Peer("acme", "ome.acme.example", 1119),
    ]
    assert seed_peers.read_peers(tls) == [
        Peer("widget", "127.0.2.1", 11901),
        Peer("acme", "127.0.2.2", 11901),
    ]


def test_newgroups_oldest_first_by_article_number(tmp_path: Path) -> None:
    for number in (10, 2, 1):
        article(tmp_path, f"control/newgroup/{number}", mtime=1000)
    article(tmp_path, "control/cancel/1", mtime=1000)  # not a newgroup
    assert seed_peers.newgroup_batch(tmp_path) == [
        "control/newgroup/1",
        "control/newgroup/2",
        "control/newgroup/10",
    ]


def test_no_newgroups_on_a_fresh_node(tmp_path: Path) -> None:
    assert seed_peers.newgroup_batch(tmp_path) == []


def test_cards_once_oldest_first_without_control_or_junk(tmp_path: Path) -> None:
    article(tmp_path, "ome/test/2", mtime=3000)
    cross = article(tmp_path, "ome/odisee/math/1", mtime=1000)
    (tmp_path / "ome/iskme/oer").mkdir(parents=True)
    os.link(cross, tmp_path / "ome/iskme/oer/7")  # cross-posted: one file, two names
    article(tmp_path, "ome/test/1", mtime=2000)
    article(tmp_path, "control/newgroup/1", mtime=500)
    article(tmp_path, "junk/1", mtime=500)
    cards = seed_peers.card_batch(tmp_path)
    assert len(cards) == 3, cards
    assert cards[0] in ("ome/odisee/math/1", "ome/iskme/oer/7")
    assert cards[1:] == ["ome/test/1", "ome/test/2"]


def test_a_new_peer_is_due(tmp_path: Path) -> None:
    assert seed_peers.is_due(
        Peer("new", "h", 119), now=DAY, interval=DAY, state=tmp_path
    )


def test_a_peer_is_due_again_after_the_interval(tmp_path: Path) -> None:
    peer = Peer("b", "h", 119)
    seed_peers.mark_done(peer, now=1000, state=tmp_path)
    assert not seed_peers.is_due(peer, now=1000 + DAY - 1, interval=DAY, state=tmp_path)
    assert seed_peers.is_due(peer, now=1000 + DAY, interval=DAY, state=tmp_path)


def test_a_broken_state_file_means_send_again(tmp_path: Path) -> None:
    (tmp_path / "b").write_text("not a time\n")
    assert seed_peers.is_due(Peer("b", "h", 119), now=1, interval=DAY, state=tmp_path)


def fake_innxmit(tmp_path: Path) -> str:
    """Hangs for a peer whose host starts with "silent", like a peer that stopped
    answering; for any other peer it sends the batch (removes it), as innxmit does."""
    script = tmp_path / "innxmit"
    # innxmit -t SECONDS -P PORT HOST BATCH; exec, so the timeout stops the sleep too
    script.write_text(
        '#!/bin/sh\ncase "$5" in silent*) exec sleep 30 ;; esac\nrm -f "$6"\n'
    )
    script.chmod(0o755)
    return str(script)


def test_a_peer_that_stops_answering_is_given_up(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(seed_peers, "INNXMIT", fake_innxmit(tmp_path))
    monkeypatch.setattr(seed_peers, "OUTGOING", tmp_path)
    monkeypatch.setattr(seed_peers, "SEND_TIMEOUT", 1)
    peer = Peer("widget", "silent.widget.example", 119)
    assert not seed_peers.send(peer, ["ome/test/1"], "cards")
    assert (
        "widget (silent.widget.example:119) stopped answering"
        in capsys.readouterr().err
    )
    assert not (tmp_path / "ome-seed-widget.cards").exists()


def test_the_next_peer_gets_its_round_after_a_silent_one(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(seed_peers, "newgroup_batch", list)
    monkeypatch.setattr(seed_peers, "card_batch", lambda: ["ome/test/1"])
    monkeypatch.setattr(seed_peers, "INNXMIT", fake_innxmit(tmp_path))
    monkeypatch.setattr(seed_peers, "OUTGOING", tmp_path)
    monkeypatch.setattr(seed_peers, "STATE", tmp_path / "state")
    monkeypatch.setattr(seed_peers, "SEND_TIMEOUT", 1)
    done: list[str] = []
    monkeypatch.setattr(
        seed_peers, "mark_done", lambda peer, _now: done.append(peer.name)
    )
    peers = [Peer("widget", "silent.widget.example", 119),
             Peer("acme", "ome.acme.example", 119)]  # fmt: skip
    start = time.monotonic()
    assert not seed_peers.run(peers, 0, interval=None)
    assert done == ["acme"]
    assert time.monotonic() - start < 10, "acme waited for the silent peer"
