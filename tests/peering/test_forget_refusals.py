"""
forget-refusals.sh (#362): at the first start after the update to seeding, a node
forgets the old cards it refused and remembered, so its peers can send them again. Cards
it has stay known, so they still arrive once. Runs in the NNTP image, on a history
made here.

Skipped by default. Run it with:
    uv run pytest tests/peering -m peering -v
"""

import hashlib
import subprocess

import pytest

from .nodes import PeeringNodes

pytestmark = [pytest.mark.peering, pytest.mark.thread_unsafe, pytest.mark.iterations(1)]

IMAGE = "ome-nntp:peering-test"  # Built by the fixture, see compose.yaml
SCRIPT = "/usr/local/lib/ome/forget-refusals.sh"
TOKEN = "@030000000001000000010000000000000000@"  # noqa: S105 - a storage token
STORED, REFUSED = "<stored@test.invalid>", "<refused@test.invalid>"


def line(message_id: str, token: str = "") -> str:
    """A line of INN's history: a remembered refusal has no storage token."""
    digest = hashlib.md5(message_id.encode()).hexdigest().upper()  # noqa: S324 - INN's hash
    return f"[{digest}]\t1700000000~-~1700000000" + (f"\t{token}" if token else "")


def in_image(script: str) -> str:
    news = "setpriv --reuid=news --regid=news --init-groups"
    lookup = "; ".join(
        f'printf "%s %s\\n" "{mid}" "$(grephistory "{mid}" 2>&1)"'
        for mid in (STORED, REFUSED)
    )
    shell = (
        # makedbz needs a domain; the entrypoint renders a real inn.conf
        "echo 'domain: test.invalid' >> /etc/news/inn.conf; cd /var/lib/news; "
        "PATH=/usr/lib/news/bin:$PATH; "
        f"printf '%s\\n' '{line(STORED, TOKEN)}' '{line(REFUSED)}' > history; "
        f"chown news:news history; {news} makedbz -f history -s 3; "
        f"{script.format(news=news, lookup=lookup)}"
    )
    result = subprocess.run(  # noqa: S603 - fixed command, the history is made here
        ["docker", "run", "--rm", "--entrypoint", "sh", IMAGE, "-c", shell],  # noqa: S607
        capture_output=True, text=True, check=True, timeout=60,
    )  # fmt: skip
    return result.stdout + result.stderr


def test_a_refused_card_is_forgotten_and_a_stored_one_kept(
    peering_nodes: PeeringNodes,  # noqa: ARG001 - builds the image
) -> None:
    out = in_image("{lookup}; echo ---; {news} " + SCRIPT + "; {lookup}")
    before, after = out.split("---")
    assert f"{REFUSED} /dev/null" in before  # remembered: innd would refuse it
    assert "Forgot 1 cards" in after
    assert f"{STORED} {TOKEN}" in after
    assert f"{REFUSED} grephistory: not found" in after  # innd takes it again


def test_it_runs_only_once(peering_nodes: PeeringNodes) -> None:  # noqa: ARG001
    """A refusal remembered after the first run stays: from then on the config of
    #362 decides (remembertrash: false)."""
    out = in_image(
        "{news} " + SCRIPT + f"; printf '%s\\n' '{line(REFUSED)}' >> history; "
        "{news} " + SCRIPT + "; echo lines=$(wc -l < history)"
    )
    assert out.count("Forgot") == 1
    assert "lines=2" in out


def test_a_failure_leaves_history_as_it_was(peering_nodes: PeeringNodes) -> None:  # noqa: ARG001
    """A folder where makedbz writes its new index makes it fail: the old history stays,
    no stamp is set, so the next start tries again."""
    out = in_image(
        "mkdir history.ome-new.dir; {news} " + SCRIPT + "; echo rc=$?; {lookup}; "
        "ls ome-forgot-refusals 2>&1; true"
    )
    assert "rc=0" not in out
    assert f"{STORED} {TOKEN}" in out
    assert f"{REFUSED} /dev/null" in out  # still remembered: nothing changed
    assert "No such file" in out  # no stamp
