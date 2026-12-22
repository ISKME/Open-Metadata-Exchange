"""
Check deploy/kubernetes: the base, the TLS component and the example overlay.

It renders them with "kubectl kustomize", as "kubectl apply -k" does, without a cluster.
Skipped when kubectl is not installed.
"""

import shutil
import subprocess
from functools import cache
from pathlib import Path

import pytest

yaml = pytest.importorskip("yaml")

KUBERNETES = Path(__file__).resolve().parent.parent / "deploy" / "kubernetes"
KUBECTL = shutil.which("kubectl")
TLS_PORT = 5119

pytestmark = pytest.mark.skipif(KUBECTL is None, reason="needs kubectl")


@cache
def render(folder: str) -> dict[tuple[str, str], dict]:
    """The objects of a kustomization in deploy/kubernetes, by kind and name."""
    result = subprocess.run(  # noqa: S603 - fixed arguments, no shell
        [KUBECTL, "kustomize", str(KUBERNETES / folder)],
        capture_output=True, text=True, check=False, timeout=60,
    )  # fmt: skip
    assert result.returncode == 0, f"kustomize {folder} failed: {result.stderr}"
    return {
        (doc["kind"], doc["metadata"]["name"]): doc
        for doc in yaml.safe_load_all(result.stdout)
    }


def pod(objects: dict) -> dict:
    return objects["StatefulSet", "inn"]["spec"]["template"]["spec"]


def ports(objects: dict, service: str) -> set[int]:
    return {port["port"] for port in objects["Service", service]["spec"]["ports"]}


def test_base_has_no_tls() -> None:
    base = render("base")
    assert [c["name"] for c in pod(base)["containers"]] == ["inn"]
    assert ports(base, "inn-peers") == {119}


def test_tls_adds_the_sidecar() -> None:
    example = render("example")
    containers = {c["name"]: c for c in pod(example)["containers"]}
    assert set(containers) == {"inn", "tls"}
    stunnel = "ghcr.io/odisee-ome-2627/ome-stunnel:"
    assert containers["tls"]["image"].startswith(stunnel)
    mounts = {m["mountPath"] for m in containers["tls"]["volumeMounts"]}
    # The entrypoint of the sidecar reads these, with tls.cert_dir left at /certs.
    assert {
        "/run/secrets/ome_config",
        "/certs/own.crt",
        "/certs/own.key",
        "/certs/peers",
    } <= mounts
    secrets = {
        v["name"]: v["secret"]["secretName"]
        for v in pod(example)["volumes"]
        if "secret" in v
    }
    assert secrets == {
        "config": "ome-config",
        "tls": "ome-tls",
        "tls-peers": "ome-tls-peers",
    }


def test_tls_only_port_for_outside_peers() -> None:
    example = render("example")
    # As compose.tls.yaml: a peer outside the cluster can only reach innd over TLS.
    assert ports(example, "inn-peers") == {TLS_PORT}
    # In the cluster, a gateway passes the TLS port on to the sidecar.
    assert TLS_PORT in ports(example, "inn")


def test_example_uses_one_release_for_both_images() -> None:
    images = {
        c["image"].rsplit(":", 1)[1] for c in pod(render("example"))["containers"]
    }
    assert len(images) == 1


def test_tcproute_goes_to_the_tls_port() -> None:
    route = yaml.safe_load((KUBERNETES / "example" / "tcproute.yaml").read_text())
    backends = [ref for rule in route["spec"]["rules"] for ref in rule["backendRefs"]]
    assert backends == [{"name": "inn", "port": TLS_PORT}]
