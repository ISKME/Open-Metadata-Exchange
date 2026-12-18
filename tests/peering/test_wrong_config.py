"""
A node with a wrong config.json stops at once and says what to change (#377).

Without the check, a peer name with a space or a name used twice gave a node that kept
running, while innfeed could not read its config and sent nothing to any peer.

Skipped by default. Run it with:
    uv run pytest tests/peering -m peering -v
"""

import json
import subprocess
from pathlib import Path

import pytest

from .nodes import PeeringNodes

pytestmark = [
    pytest.mark.peering,
    pytest.mark.thread_unsafe,  # uses the image the other peering tests build
    pytest.mark.iterations(1),
]

NODE_A_CONFIG = Path(__file__).parent / "node-a.json"
IMAGE = "ome-nntp:peering-test"  # Built by the fixture, see compose.yaml


@pytest.mark.parametrize(
    ("peers", "expected"),
    [
        ([{"name": "WIDGET Org", "dns_name": "node-b"}], "peers[0].name is not valid."),
        ([{"name": "node-b"}], "peers[0].dns_name is missing."),
        ([{"name": "b", "dns_name": "node-b"}] * 2, "peers[1].name is used twice."),
    ],
    ids=["name_with_a_space", "no_dns_name", "name_used_twice"],
)
def test_a_wrong_peer_stops_the_node(
    peering_nodes: PeeringNodes, tmp_path: Path, peers: list, expected: str
) -> None:
    config = {**json.loads(NODE_A_CONFIG.read_text()), "peers": peers}
    config_file = tmp_path / "config.json"
    config_file.write_text(json.dumps(config))
    result = subprocess.run(  # noqa: S603 - fixed arguments, no shell
        [
            peering_nodes.docker, "run", "--rm",
            "-v", f"{config_file}:/run/secrets/ome_config:ro",
            IMAGE,
        ],
        capture_output=True,
        text=True,
        check=False,
        timeout=60,
    )  # fmt: skip
    assert result.returncode == 1, result.stdout + result.stderr
    assert expected in result.stderr
    assert config["nntp_user"]["password"] not in result.stdout + result.stderr
