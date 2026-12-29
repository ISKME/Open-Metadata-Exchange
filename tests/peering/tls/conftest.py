"""
Fixture for the TLS peering test: three INN nodes with the real sidecar image.

Started once per test session and always removed again, also when a test fails.
"""

import os
import shutil
import subprocess
from collections.abc import Iterator
from pathlib import Path

import pytest

from tests.peering.nodes import BUILD_TIMEOUT, NEWSGROUP, READY_TIMEOUT, wait_for

from .helpers import SIDECARS, TLS_NODES, TlsNodes


def save_logs(nodes: TlsNodes) -> None:
    """Write the logs of all services to $PEERING_LOGS_DIR/tls, if it is set.

    Called before "down", because the logs are gone with the containers. The folder
    is "tls", so the logs of the plain peering test next to it are not overwritten.
    Saving logs must never fail the test, so every error is ignored.
    """
    if not (logs_dir := os.environ.get("PEERING_LOGS_DIR")):
        return
    try:
        target = Path(logs_dir) / "tls"
        target.mkdir(parents=True, exist_ok=True)
        for service in (*TLS_NODES, *SIDECARS):
            logs = nodes.compose("logs", "--no-color", service, check=False)
            (target / f"{service}.log").write_text(
                logs.stdout + logs.stderr, encoding="utf-8"
            )
        for node in TLS_NODES:
            innfeed = nodes.exec(node, "cat", "/var/log/news/innfeed.log", check=False)
            (target / f"{node}-innfeed.log").write_text(
                innfeed.stdout + innfeed.stderr, encoding="utf-8"
            )
    except (OSError, subprocess.SubprocessError) as error:
        print(f"Could not save TLS peering logs to {logs_dir}: {error}")


def wait_sidecar(nodes: TlsNodes, sidecar: str) -> None:
    """Wait until stunnel runs, or fail with its log, which says why it stopped."""

    def started() -> bool | None:
        logs = nodes.compose("logs", "--no-color", sidecar, check=False).stdout
        return True if "Configuration successful" in logs else None

    if wait_for(started, READY_TIMEOUT) is None:
        logs = nodes.compose("logs", "--no-color", sidecar, check=False)
        pytest.fail(
            f"The sidecar {sidecar} did not start within {READY_TIMEOUT} s:\n"
            f"{logs.stdout}{logs.stderr}"
        )


@pytest.fixture(scope="session")
def tls_nodes() -> Iterator[TlsNodes]:
    """Start the TLS setup, wait until INN is ready, create the test group, clean up."""
    docker = shutil.which("docker")
    if docker is None:
        pytest.fail("The TLS peering test needs Docker with Docker Compose v2 on PATH.")
    nodes = TlsNodes(docker)
    try:
        nodes.compose("up", "--detach", "--build", timeout=BUILD_TIMEOUT)
        for node in TLS_NODES:
            nodes.wait_ready(node)
            # A node only stores articles in groups it knows.
            nodes.exec(node, "ctlinnd", "newgroup", NEWSGROUP)
        for sidecar in SIDECARS:
            wait_sidecar(nodes, sidecar)
        yield nodes
    finally:
        save_logs(nodes)
        # --volumes: the volumes of this project hold the certificates and INN's data.
        nodes.compose("down", "--remove-orphans", "--volumes", check=False)
