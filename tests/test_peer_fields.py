"""
A peer in config.json needs only a name and a dns_name (#377).

port is 119 unless it is given. incoming_ip is an extra address to trust, for a peer
whose outgoing address is not the one behind its dns_name. Both are only used with TLS
off (development): with TLS, a peer is known by its certificate (test_tls_peers.py).
"""

import json
from pathlib import Path

import pytest

from .test_inn_config_examples import TEMPLATES, render_config

PRESEED = TEMPLATES.parents[1] / "preseed.sh.j2"


def render(template: Path, **fields: object) -> str:
    """The template for one peer with TLS off: the required fields plus the given."""
    peer = {"name": "widget", "dns_name": "nntp.widget.example", **fields}
    return render_config.render(template, {"peers": [peer], "tls": {"enabled": False}})


def value(text: str, key: str) -> str:
    """The value of the last "key: value" line: the peer blocks are at the end."""
    lines = [line.strip() for line in text.splitlines()]
    return [line for line in lines if line.startswith(f"{key}:")][-1].split(":", 1)[1]


@pytest.mark.parametrize(
    ("fields", "expected"),
    [
        ({}, '"nntp.widget.example"'),
        ({"incoming_ip": "203.0.113.20"}, '"nntp.widget.example, 203.0.113.20"'),
    ],
    ids=["dns_name_only", "with_incoming_ip"],
)
def test_incoming_conf_trusts_the_given_addresses(
    fields: dict[str, str], expected: str
) -> None:
    text = render(TEMPLATES / "incoming.conf.j2", **fields)
    assert value(text, "hostname").strip() == expected


@pytest.mark.parametrize(
    ("fields", "expected"),
    [({}, "119"), ({"port": 1119}, "1119")],
    ids=["default", "other_port"],
)
def test_port_is_119_unless_given(fields: dict[str, int], expected: str) -> None:
    peers = render(TEMPLATES / "innfeed.conf.j2", **fields).split("##  Peers.")[1]
    assert f"port-number: {expected}\n" in peers
    assert f"nntp.widget.example:{expected}" in render(PRESEED, **fields)


def test_config_example_has_no_real_host() -> None:
    """Who copies the example must not connect to somebody's real node."""
    config = json.loads((TEMPLATES.parents[3] / "config.json.example").read_text())
    hosts = [config["hostname"], *(peer["dns_name"] for peer in config["peers"])]
    # RFC 2606: example.org and *.example never belong to anyone.
    assert all(host.endswith((".example.org", ".example")) for host in hosts), hosts
