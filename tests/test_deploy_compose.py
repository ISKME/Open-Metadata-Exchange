"""
Check deploy/compose.yaml, the compose file for production nodes.

It reads the file through "docker compose config", so the variables are filled in
as on a real node. Skipped when Docker Compose is not installed.
"""

import json
import os
import shutil
import subprocess
from functools import cache
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
DEPLOY = REPO_ROOT / "deploy"
COMPOSE_FILE = DEPLOY / "compose.yaml"
TEST_CONFIG = REPO_ROOT / "tests" / "peering" / "node-a.json"  # No real credentials
NODE_SERVICES = {"nntp-net", "nntp-server", "nntp-tls", "fastapi-server", "imls-react"}
# Only holds the network of the node, like the pause container of a pod.
NETWORK_HOLDER = "nntp-net"
PAUSE_IMAGE = (
    "registry.k8s.io/pause:3.10.1"
    "@sha256:278fb9dbcca9518083ad1e11276933a2e96f23de604a3a08cc3c80002767d24c"
)
WATCHTOWER_LABEL = "com.centurylinklabs.watchtower.enable"
DOCKER = shutil.which("docker")

pytestmark = pytest.mark.skipif(DOCKER is None, reason="needs Docker Compose")


@cache
def compose_config(*args: str, **settings: str) -> dict:
    """The compose file as Docker Compose reads it, with these settings set."""
    env = {k: v for k, v in os.environ.items() if not k.startswith("OME_")}
    env |= {"OME_CONFIG": str(TEST_CONFIG)} | settings
    result = subprocess.run(  # noqa: S603 - fixed arguments, no shell
        [DOCKER, "compose", "-f", COMPOSE_FILE, *args, "config", "--format", "json"],
        capture_output=True, text=True, check=False, env=env, timeout=60,
    )  # fmt: skip
    assert result.returncode == 0, f"docker compose config failed: {result.stderr}"
    return json.loads(result.stdout)


def test_only_published_images() -> None:
    services = compose_config()["services"]
    assert set(services) == NODE_SERVICES
    assert services[NETWORK_HOLDER]["image"] == PAUSE_IMAGE, "pinned by digest"
    for name, service in services.items():
        assert "build" not in service, f"{name} builds an image"
        if name == NETWORK_HOLDER:
            continue
        assert service["image"].startswith("ghcr.io/odisee-ome-2627/ome-"), name
        assert service["image"].endswith(":stable"), name


def test_registry_and_version_can_be_set() -> None:
    services = compose_config(
        OME_REGISTRY="registry.example.org/ome", OME_VERSION="2026.11.25"
    )["services"]
    assert (
        services["nntp-server"]["image"]
        == "registry.example.org/ome/ome-nntp:2026.11.25"
    )


def test_node_restarts_and_stops_cleanly() -> None:
    services = compose_config()["services"]
    for name, service in services.items():
        assert service["restart"] == "unless-stopped", name
    nntp = services["nntp-server"]
    assert nntp.get("stop_grace_period") == "30s", "innd needs time to stop cleanly"
    assert (
        services["fastapi-server"]["depends_on"]["nntp-server"]["condition"]
        == "service_healthy"
    )
    assert {volume["target"] for volume in nntp["volumes"]} == {
        "/var/lib/news",
        "/var/spool/news",
    }


def test_api_runs_in_production_mode_and_is_not_published() -> None:
    api = compose_config()["services"]["fastapi-server"]
    assert "run" in api["command"]
    assert "dev" not in api["command"]
    assert not api.get("ports"), "the API must only be reachable through the frontend"


def test_peers_reach_only_the_tls_port_on_ipv4_only() -> None:
    # Peers send articles over TLS (INSTALL.md), and the nftables rule of FIREWALL.md
    # only sees IPv4: on IPv6, Docker would pass the traffic past it.
    services = compose_config()["services"]
    (port,) = services[NETWORK_HOLDER]["ports"]
    assert (port["host_ip"], str(port["published"]), port["target"]) == (
        "0.0.0.0",  # noqa: S104 - IPv4 only, on purpose
        "5119",
        5119,
    )
    for name, service in services.items():
        if name not in {NETWORK_HOLDER, "imls-react"}:
            assert not service.get("ports"), f"{name} publishes a port"


def test_tls_port_on_the_host_can_be_set() -> None:
    (port,) = compose_config(OME_TLS_PORT="563")["services"][NETWORK_HOLDER]["ports"]
    assert (str(port["published"]), port["target"]) == ("563", 5119)


def test_inn_and_stunnel_share_the_network_of_the_holder() -> None:
    """#510: the network survives a restart of INN or of stunnel."""
    services = compose_config()["services"]
    for name in ("nntp-server", "nntp-tls"):
        assert services[name]["network_mode"] == f"service:{NETWORK_HOLDER}", name
        assert not services[name].get("networks"), name
    ome_net = services[NETWORK_HOLDER]["networks"]["ome_net"]
    # The API reaches INN by this name and address.
    assert ome_net["aliases"] == ["nntp-server"]
    assert ome_net["ipv4_address"] == "172.21.0.2"
    assert services["fastapi-server"]["environment"]["INN_SERVER_NAME"] == "nntp-server"


def test_the_certificates_are_mounted_read_only() -> None:
    tls = compose_config()["services"]["nntp-tls"]
    assert [(v["source"], v["target"], v["read_only"]) for v in tls["volumes"]] == [
        (str(DEPLOY / "tls"), "/certs", True)
    ]
    assert tls["depends_on"]["nntp-server"]["condition"] == "service_healthy"


def test_watchtower_only_with_the_autoupdate_profile() -> None:
    services = compose_config("--profile", "autoupdate")["services"]
    assert "watchtower" in services
    assert "--label-enable" in services["watchtower"]["command"]
    for name in NODE_SERVICES - {NETWORK_HOLDER}:
        labels = services[name].get("labels", {})
        assert labels.get(WATCHTOWER_LABEL) == "true", f"{name} has no Watchtower label"
    # Updating the holder would take the network away from INN and stunnel.
    assert WATCHTOWER_LABEL not in services[NETWORK_HOLDER].get("labels", {})


def test_every_service_has_resource_limits() -> None:
    """#423: a node on a shared host cannot take more than its share."""
    services = compose_config("--profile", "autoupdate")["services"]
    assert set(services) == NODE_SERVICES | {"watchtower"}
    mem_limit = {name: int(service["mem_limit"]) for name, service in services.items()}
    for name, service in services.items():
        assert mem_limit[name] > 0, f"{name} has no mem_limit"
        assert service.get("cpus", 0) > 0, f"{name} has no cpus limit"
        assert service.get("pids_limit", 0) > 0, f"{name} has no pids_limit"
    # innd and the API carry the most work of the node: give them the most room.
    heaviest = {"nntp-server", "fastapi-server"}
    for name in heaviest:
        assert mem_limit[name] >= 2**30, f"{name} should get at least 1g"
    for name in NODE_SERVICES - heaviest - {NETWORK_HOLDER}:
        assert mem_limit[name] < mem_limit["nntp-server"], name
    # The pause container only holds the network namespace: keep it to a sliver.
    assert mem_limit[NETWORK_HOLDER] <= 32 * 2**20


def committed_deploy_files() -> list[str]:
    """Files in deploy/ that are in git; a local config.json or .env never is."""
    git = shutil.which("git")
    if git is None:
        return []
    result = subprocess.run(  # noqa: S603 - fixed arguments, no shell
        [git, "ls-files", "-z", "deploy"],
        cwd=REPO_ROOT, capture_output=True, text=True, check=False, timeout=30,
    )  # fmt: skip
    if result.returncode != 0:  # Not a git checkout, such as a release tarball
        return []
    return sorted(name for name in result.stdout.split("\0") if name)


@pytest.mark.parametrize("name", committed_deploy_files())
def test_no_password_in_deploy(name: str) -> None:
    text = (REPO_ROOT / name).read_text(errors="replace").lower()
    assert "password" not in text, f"{name} mentions a password"
