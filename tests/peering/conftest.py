"""
Fixture for the peering test: two INN nodes started with Docker Compose.

The nodes are started once per test session and always removed again,
also when a test fails. Their configs are node-a.json and node-b.json plus the
public keys of three test libraries, made fresh for every run (see LIBRARIES).
"""

import json
import os
import shutil
import subprocess
from collections.abc import Iterator
from pathlib import Path

import pytest

from tools.ome_control.control import Signer

from .nodes import BUILD_TIMEOUT, COMPOSE_FILE, LATE_NODE, NODES, PeeringNodes

HERE = Path(__file__).parent
# The libraries whose signed newgroups both nodes accept: Odisee runs node-a, HoGent
# runs node-b, ISKME runs neither (its newgroups still reach both, #374).
LIBRARIES = {"odisee": "Odisee", "hogent": "HoGent", "iskme": "ISKME"}


def save_logs(nodes: PeeringNodes) -> None:
    """Write the logs of both nodes to $PEERING_LOGS_DIR, if it is set.

    Called before "down", because the logs are gone with the containers.
    Saving logs must never fail the test, so every error is ignored.
    """
    if not (logs_dir := os.environ.get("PEERING_LOGS_DIR")):
        return
    try:
        target = Path(logs_dir)
        target.mkdir(parents=True, exist_ok=True)
        for node in NODES:
            compose_logs = nodes.compose("logs", "--no-color", node, check=False)
            (target / f"{node}-compose.log").write_text(
                compose_logs.stdout + compose_logs.stderr
            )
            innfeed = nodes.exec(node, "cat", "/var/log/news/innfeed.log", check=False)
            (target / f"{node}-innfeed.log").write_text(innfeed.stdout + innfeed.stderr)
    except (OSError, subprocess.SubprocessError) as error:
        print(f"Could not save peering logs to {logs_dir}: {error}")


@pytest.fixture(scope="session")
def libraries(tmp_path_factory: pytest.TempPathFactory) -> dict[str, Signer]:
    """Throw-away PGP keys of the test libraries, made with the OME signer."""
    if shutil.which("gpg") is None:
        pytest.fail("The peering test needs GnuPG (gpg) to make the library keys.")
    keys = tmp_path_factory.mktemp("library-keys")
    signers = {}
    for short, name in LIBRARIES.items():
        signer = Signer(keys / short, f"ome.{short}", name, f"ome@{short}.invalid")
        signer.make_key()
        signers[short] = signer
    return signers


def node_configs(libraries: dict[str, Signer], folder: Path) -> Path:
    """The configs of node-a, node-b and node-c with a "libraries" block, and a compose
    override that mounts them instead. Returns the override."""
    trusted = [
        {
            "name": signer.name,
            "namespace": signer.namespace,
            "fingerprint": signer.fingerprint(),
            "public_key": signer.public_key(),
        }
        for signer in libraries.values()
    ]
    secrets = {}
    for node in (*NODES, LATE_NODE):
        config = json.loads((HERE / f"{node}.json").read_text())
        config["libraries"] = trusted
        path = folder / f"{node}.json"
        path.write_text(json.dumps(config, indent=4) + "\n")
        secrets[f"{node.replace('-', '_')}_config"] = {"file": str(path)}
    override = folder / "compose.override.yaml"
    override.write_text(json.dumps({"secrets": secrets}, indent=2))  # JSON is YAML
    return override


@pytest.fixture(scope="session")
def peering_nodes(
    libraries: dict[str, Signer], tmp_path_factory: pytest.TempPathFactory
) -> Iterator[PeeringNodes]:
    """Start both nodes, wait until INN and the test group are ready, clean up."""
    docker = shutil.which("docker")
    if docker is None:
        pytest.fail("The peering test needs Docker with Docker Compose v2 on PATH.")
    override = node_configs(libraries, tmp_path_factory.mktemp("configs"))
    nodes = PeeringNodes(docker, (COMPOSE_FILE, override))
    try:
        nodes.compose("up", "--detach", "--build", timeout=BUILD_TIMEOUT)
        for node in NODES:
            nodes.wait_ready(node)
            # A node only stores articles in groups it knows. preseed.sh creates
            # the group from local_newsgroups in node-*.json (post_start hook).
            nodes.wait_group(node)
        yield nodes
    finally:
        save_logs(nodes)
        # --volumes deletes the INN data of these two test nodes (project
        # ome-peering-test only), so the next run starts empty. Never on a real node.
        nodes.compose("down", "--volumes", "--remove-orphans", check=False)
