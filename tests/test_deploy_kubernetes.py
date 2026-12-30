"""
Check deploy/kubernetes: the base (INN with TLS between peers) and the example overlay.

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


def test_base_has_tls() -> None:
    base = render("base")
    containers = {c["name"]: c for c in pod(base)["containers"]}
    assert set(containers) == {"inn", "tls"}
    stunnel = "ghcr.io/odisee-ome-2627/ome-stunnel:"
    assert containers["tls"]["image"].startswith(stunnel)
    mounts = {m["mountPath"] for m in containers["tls"]["volumeMounts"]}
    # The entrypoint of the TLS container reads these, with tls.cert_dir left at /certs.
    assert {
        "/run/secrets/ome_config",
        "/certs/own.crt",
        "/certs/own.key",
        "/certs/peers",
    } <= mounts
    secrets = {
        v["name"]: v["secret"]["secretName"]
        for v in pod(base)["volumes"]
        if "secret" in v
    }
    assert secrets == {
        "config": "ome-config",
        "tls": "ome-tls",
        "tls-peers": "ome-tls-peers",
    }


@pytest.mark.parametrize("folder", ["base", "example"])
def test_only_the_tls_port_leaves_the_pod(folder: str) -> None:
    objects = render(folder)
    # As deploy/compose.yaml: peers reach innd only over TLS, 119 stays in the pod.
    assert ports(objects, "inn-peers") == {TLS_PORT}
    # In the cluster, a gateway passes the TLS port on to the TLS container.
    assert ports(objects, "inn") == {TLS_PORT}


def test_example_uses_one_release_for_both_images() -> None:
    images = {
        c["image"].rsplit(":", 1)[1] for c in pod(render("example"))["containers"]
    }
    assert len(images) == 1


def test_tcproute_goes_to_the_tls_port() -> None:
    route = yaml.safe_load((KUBERNETES / "example" / "tcproute.yaml").read_text())
    backends = [ref for rule in route["spec"]["rules"] for ref in rule["backendRefs"]]
    assert backends == [{"name": "inn", "port": TLS_PORT}]
