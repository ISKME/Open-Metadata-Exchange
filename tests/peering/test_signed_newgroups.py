"""
Peering test: a library creates its newsgroups on every node with a signed newgroup.

Both nodes trust the keys of Odisee (ome.odisee.*), HoGent (ome.hogent.*) and ISKME
(ome.iskme.*), from "libraries" in their config (see conftest.py). Each test hands a
control message to node-a, as an admin would, and checks what node-b does with it.
A refusal is checked in INN's own syslog lines, so a test never passes only because
the message did not arrive yet.
"""

import json
import subprocess
import time
import uuid
from collections.abc import Callable
from pathlib import Path

import pytest

from tools.ome_control.control import (
    Control,
    Signer,
    newgroup,
    resend,
    signed_article,
)

from .nodes import INN_BIN, PeeringNodes, wait_for

pytestmark = [pytest.mark.peering, pytest.mark.thread_unsafe, pytest.mark.iterations(1)]

HERE = Path(__file__).parent
WAIT = 30  # seconds for a control message to reach node-b and be done


@pytest.fixture(scope="module")
def nodes(peering_nodes: PeeringNodes) -> PeeringNodes:
    """The peering nodes, under the short name these tests use."""
    return peering_nodes


@pytest.fixture(scope="module")
def mallory(tmp_path_factory: pytest.TempPathFactory) -> Signer:
    """A key that no node trusts, with the user ID of a trusted library."""
    signer = Signer(tmp_path_factory.mktemp("mallory"), "ome.odisee", "Mallory",
                    "ome@mallory.invalid")  # fmt: skip
    signer.make_key()
    return signer


def inject(nodes: PeeringNodes, node: str, article: str) -> None:
    """Hand a control message to innd like a peer would (rnews), as user news.

    inews refuses control messages ("ask your news administrator").
    """
    nodes.compose("exec", "-T", "-u", "news", node, f"{INN_BIN}/rnews",
                  input_text=article)  # fmt: skip


def read(nodes: PeeringNodes, node: str, path: str) -> str:
    return nodes.exec(node, "cat", path, check=False).stdout


def log_of(nodes: PeeringNodes, node: str) -> str:
    """What INN logged on the node: the image sends its syslog to the container logs."""
    return nodes.compose("logs", "--no-color", "--no-log-prefix", node).stdout


def has_group(nodes: PeeringNodes, node: str, group: str) -> bool:
    active = read(nodes, node, "/var/lib/news/active")
    return any(line.split()[0] == group for line in active.splitlines() if line)


def description(nodes: PeeringNodes, node: str, group: str) -> str:
    for line in read(nodes, node, "/var/lib/news/newsgroups").splitlines():
        name, _, text = line.partition("\t")
        if name == group:
            return text.strip()
    return ""


def message_id(article: str) -> str:
    return next(
        line.split(" ", 1)[1]
        for line in article.splitlines()
        if line.startswith("Message-ID:")
    )


def until(check: Callable[[], bool], timeout: float = WAIT) -> bool:
    return wait_for(lambda: True if check() else None, timeout) is True


def refused(nodes: PeeringNodes, node: str, article: str) -> bool:
    """controlchan logged that pgpverify refused this message (its Message-ID)."""
    wanted = message_id(article)
    return any(
        "pgpverify failed" in line and wanted in line
        for line in log_of(nodes, node).splitlines()
    )


def plain(kind: str, group: str, body: str) -> Control:
    """A control message without the MIME parts that newgroup() adds."""
    return Control(group, f"cmsg {kind} {group}", f"{kind} {group}",
                   "text/plain; charset=UTF-8", body)  # fmt: skip


def group_of(library: str) -> str:
    return f"ome.{library}.test{uuid.uuid4().hex[:8]}"


def why(nodes: PeeringNodes) -> str:
    """What INN logged on node-b, for a failing assert."""
    return f"===== node-b: logs =====\n{log_of(nodes, 'node-b')[-3000:]}"


def test_a_signed_newgroup_reaches_every_node(
    nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """Odisee signs a newgroup in its namespace: both nodes create it, described."""
    group = group_of("odisee")
    inject(nodes, "node-a", newgroup(libraries["odisee"], group, "Odisee: Physics"))
    assert until(lambda: has_group(nodes, "node-b", group)), why(nodes)
    assert has_group(nodes, "node-a", group)
    assert description(nodes, "node-b", group) == "Odisee: Physics"


def test_a_library_that_runs_no_peer_can_create_groups(
    nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """ISKME runs neither node, yet its key is trusted: trust is per library, not
    per peer (#374)."""
    group = group_of("iskme")
    inject(nodes, "node-a", newgroup(libraries["iskme"], group, "ISKME: OER"))
    assert until(lambda: has_group(nodes, "node-b", group)), why(nodes)


def test_a_description_keeps_its_accents(
    nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """The signer marks the description as UTF-8 (charset in its MIME part): without
    it, control.ctl would read it as cp1252."""
    group = group_of("hogent")
    inject(nodes, "node-a", newgroup(libraries["hogent"], group, "Université Gent"))
    assert until(lambda: has_group(nodes, "node-b", group)), why(nodes)
    assert description(nodes, "node-b", group) == "Université Gent"


def unsigned(article: str) -> str:
    head, body = article.split("\n\n", 1)
    kept = [line for line in head.splitlines()
            if not line.startswith(("X-PGP-Sig", "\t"))]  # fmt: skip
    return "\n".join(kept) + "\n\n" + body


@pytest.mark.parametrize(
    "case",
    ["unsigned", "untrusted_key", "changed_after_signing"],
)
def test_a_newgroup_that_is_not_allowed_is_refused(
    nodes: PeeringNodes, libraries: dict[str, Signer], mallory: Signer, case: str
) -> None:
    """Only the owner of a namespace creates groups in it, and only unchanged.
    untrusted_key: Mallory's key carries the user ID ome.odisee, but is not in the
    keyring."""
    group = group_of("odisee")
    if case == "unsigned":
        article = unsigned(newgroup(libraries["odisee"], group, "unsigned"))
    elif case == "untrusted_key":
        article = newgroup(mallory, group, "not trusted")
    else:
        other = group_of("odisee")
        article = newgroup(libraries["odisee"], group, "original")
        article = article.replace(group, other)
        group = other
    inject(nodes, "node-a", article)
    assert until(lambda: refused(nodes, "node-b", article)), why(nodes)
    assert not has_group(nodes, "node-b", group)
    assert not has_group(nodes, "node-a", group)


def test_hogent_cannot_sign_for_odisee(
    nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """A valid HoGent signature on a newgroup for an Odisee group is refused: the
    rule for ome.odisee.* asks for the key named ome.odisee."""
    group = group_of("odisee")
    control = plain("newgroup", group, f"{group}\tnot HoGent's\n")
    article = signed_article(libraries["hogent"], control)
    inject(nodes, "node-a", article)
    assert until(lambda: refused(nodes, "node-b", article)), why(nodes)
    assert not has_group(nodes, "node-b", group)


def test_a_signed_rmgroup_removes_nothing(
    nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """Removing a group is never automatic, not even with the owner's signature:
    INN only mails the admin (and logs it)."""
    odisee = libraries["odisee"]
    group = group_of("odisee")
    inject(nodes, "node-a", newgroup(odisee, group, "to keep"))
    assert until(lambda: has_group(nodes, "node-b", group)), why(nodes)
    control = plain("rmgroup", group, f"{group} is no longer used.\n")
    article = signed_article(odisee, control)
    inject(nodes, "node-a", article)
    # controlchan logs the action it took: "mail" (the article is named by its token)
    done = f"control_rmgroup, {group} "
    assert until(lambda: any(
        done in line and ", mail, " in line
        for line in log_of(nodes, "node-b").splitlines()
    )), why(nodes)  # fmt: skip
    time.sleep(5)  # Give a wrong rule time to act
    assert has_group(nodes, "node-b", group)
    assert has_group(nodes, "node-a", group)


def logged(nodes: PeeringNodes, node: str, kind: str, group: str) -> list[str]:
    """controlchan's lines about a control message for group, such as
    "control_newgroup, ome.odisee.x ..., verify-ome.odisee, ..."."""
    wanted = f"control_{kind}, {group} "
    return [line for line in log_of(nodes, node).splitlines() if wanted in line]


def innfeed_starts(nodes: PeeringNodes, node: str) -> int:
    """How often innfeed started, without the starts by the periodic flush (#308)."""
    log = log_of(nodes, node)
    return log.count("]: ME starting at ") - log.count("innd: innfeed! flush")


def test_resend_brings_a_missed_group(
    nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """node-b missed a newgroup (here: made with ctlinnd on node-a only). Odisee sends
    the newgroups of its groups again, in one batch: node-b creates the missed one."""
    odisee = libraries["odisee"]
    known = group_of("odisee")
    missed = f"{known}.missed"  # Sorted after known: the second article of the batch
    inject(nodes, "node-a", newgroup(odisee, known, "Odisee: known"))
    assert until(lambda: has_group(nodes, "node-b", known)), why(nodes)
    nodes.exec("node-a", "ctlinnd", "newgroup", missed)
    assert not has_group(nodes, "node-b", missed)
    batch = resend(odisee, {known: "Odisee: known", missed: "Odisee: missed"})
    inject(nodes, "node-a", batch)
    assert until(lambda: has_group(nodes, "node-b", missed)), why(nodes)
    assert description(nodes, "node-b", missed) == "Odisee: missed"


def test_a_newgroup_for_an_existing_group_restarts_nothing(
    nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """Sending a newgroup again is harmless: innd does not restart innfeed for a
    group it already has (a restart writes innfeed's buffered backlog, see #308).
    Decides whether newgroups may be sent again on a timer."""
    odisee = libraries["odisee"]
    group = group_of("odisee")
    inject(nodes, "node-a", newgroup(odisee, group, "Odisee: same"))
    assert until(lambda: len(logged(nodes, "node-b", "newgroup", group)) == 1)
    time.sleep(3)  # Let a restart from the first newgroup finish
    before = innfeed_starts(nodes, "node-b")
    inject(nodes, "node-a", newgroup(odisee, group, "Odisee: same"))
    assert until(lambda: len(logged(nodes, "node-b", "newgroup", group)) == 2), why(
        nodes
    )
    time.sleep(3)
    assert innfeed_starts(nodes, "node-b") == before, why(nodes)


def test_a_signed_checkgroups_changes_nothing(
    nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """A checkgroups is a full list: every group missing from it would be removed on
    every node. So even Odisee's signed checkgroups only mails the admin."""
    odisee = libraries["odisee"]
    kept, listed = group_of("odisee"), group_of("odisee")
    inject(nodes, "node-a", newgroup(odisee, kept, "not in the list"))
    assert until(lambda: has_group(nodes, "node-b", kept)), why(nodes)
    serial = int(time.time())
    control = Control(listed, f"cmsg checkgroups scope:ome.odisee #{serial}",
                      f"checkgroups scope:ome.odisee #{serial}",
                      "application/news-checkgroups; charset=UTF-8",
                      f"{listed}\tin the list\n")  # fmt: skip
    inject(nodes, "node-a", signed_article(odisee, control))
    assert until(lambda: any(
        "control_checkgroups, ^ome\\.odisee\\." in line and ", mail, " in line
        for line in log_of(nodes, "node-b").splitlines()
    )), why(nodes)  # fmt: skip
    time.sleep(5)  # Give a wrong rule time to act
    assert has_group(nodes, "node-b", kept), why(nodes)
    assert not has_group(nodes, "node-b", listed)


def test_a_wrong_fingerprint_stops_the_node(
    nodes: PeeringNodes, libraries: dict[str, Signer], tmp_path: Path
) -> None:
    """A key that does not match its pinned fingerprint stops the start with a
    clear message, before INN runs."""
    config = json.loads((HERE / "node-a.json").read_text())
    config["libraries"] = [
        {
            "name": "Odisee",
            "namespace": "ome.odisee",
            "fingerprint": libraries["hogent"].fingerprint(),
            "public_key": libraries["odisee"].public_key(),
        }
    ]
    path = tmp_path / "config.json"
    path.write_text(json.dumps(config))
    result = subprocess.run(  # noqa: S603 - fixed arguments, no shell
        [nodes.docker, "run", "--rm", "-v", f"{path}:/run/secrets/ome_config:ro",
         "ome-nntp:peering-test"],
        capture_output=True, text=True, check=False, timeout=60,
    )  # fmt: skip
    assert result.returncode == 1, result.stdout + result.stderr
    assert "config.json pins" in result.stderr
