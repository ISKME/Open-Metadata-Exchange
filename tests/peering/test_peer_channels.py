"""
Who may create a channel (#506): under ome.*, any agreed peer; in the namespace of a
library in "libraries", only that library with its key.

These tests check the first rule and what a peer must not be able to do with it. The
signed rule is in test_signed_newgroups.py. A refusal is checked in INN's own log lines,
so a test never passes only because a message did not arrive yet.

Skipped by default. Run it with:
    uv run pytest tests/peering -m peering -v
"""

import importlib.util
import json
import sys
import time
import uuid
from collections.abc import Callable
from email.utils import formatdate
from pathlib import Path

import pytest

from tools.ome_control.control import Signer, newgroup

from .nodes import INN_BIN, PeeringNodes, wait_for

pytestmark = [pytest.mark.peering, pytest.mark.thread_unsafe, pytest.mark.iterations(1)]

ROOT = Path(__file__).parent.parent.parent
_spec = importlib.util.spec_from_file_location(
    "ome_newgroup", ROOT / "server_config" / "news_server" / "ome_newgroup.py"
)
assert _spec is not None
assert _spec.loader is not None
ome_newgroup = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = ome_newgroup
_spec.loader.exec_module(ome_newgroup)

WAIT = 30  # seconds for a control message to reach node-b and be done
SETTLE = 5  # seconds to give a wrong rule time to act, after the refusal is logged


def read(nodes: PeeringNodes, node: str, path: str) -> str:
    return nodes.exec(node, "cat", path, check=False).stdout


def status(nodes: PeeringNodes, node: str, group: str) -> str | None:
    """The flag of a channel in INN's active file (y, or m when moderated), or None."""
    for line in read(nodes, node, "/var/lib/news/active").splitlines():
        parts = line.split()
        if parts and parts[0] == group:
            return parts[3]
    return None


def description(nodes: PeeringNodes, node: str, group: str) -> str:
    for line in read(nodes, node, "/var/lib/news/newsgroups").splitlines():
        name, _, text = line.partition("\t")
        if name == group:
            return text.strip()
    return ""


def log_of(nodes: PeeringNodes, node: str) -> str:
    return nodes.compose("logs", "--no-color", "--no-log-prefix", node).stdout


def until(check: Callable[[], bool], timeout: float = WAIT) -> bool:
    return wait_for(lambda: True if check() else None, timeout) is True


def message_id(article: str) -> str:
    return next(line.split(" ", 1)[1] for line in article.splitlines()
                if line.startswith("Message-ID: "))  # fmt: skip


def logged(nodes: PeeringNodes, node: str, *parts: str) -> bool:
    return any(
        all(p in line for p in parts) for line in log_of(nodes, node).splitlines()
    )


def why(nodes: PeeringNodes) -> str:
    return f"===== node-b: logs =====\n{log_of(nodes, 'node-b')[-3000:]}"


def inject(nodes: PeeringNodes, node: str, article: str) -> None:
    """Hand a message to innd as a peer would (rnews, as user news)."""
    nodes.compose("exec", "-T", "-u", "news", node, f"{INN_BIN}/rnews",
                  input_text=article, check=False)  # fmt: skip


def new_group(prefix: str = "ome.shared") -> str:
    return f"{prefix}{uuid.uuid4().hex[:8]}"


def message(group: str, text: str = "a channel", *, extra: str = "") -> str:
    """An unsigned newgroup, as ome-newgroup makes it; extra goes after the group name
    in the Control header (such as "moderated")."""
    article = ome_newgroup.article(group, text, "node-a")
    if extra:
        article = article.replace(
            f"Control: newgroup {group}\n", f"Control: newgroup {group} {extra}\n"
        )
    return article


def control(kind: str, group: str, body: str) -> str:
    """An unsigned rmgroup or checkgroups."""
    return (
        f"Path: not-for-mail\nFrom: OME node <news@node-a>\nApproved: news@node-a\n"
        f"Newsgroups: {group}\nSubject: cmsg {kind} {group}\nControl: {kind} {group}\n"
        f"Message-ID: <{kind}-{uuid.uuid4().hex}@node-a>\n"
        f"Date: {formatdate()}\n\n{body}"
    )


def test_any_peer_creates_a_shared_channel(peering_nodes: PeeringNodes) -> None:
    """ome-newgroup on node-a: both nodes create it, with its description, and node-a
    keeps the message for a peer that joins later (#362)."""
    nodes = peering_nodes
    group = new_group("ome.compsci.algo")
    result = nodes.exec("node-a", "ome-newgroup", group, "Algorithms")
    assert "Created" in result.stdout
    assert until(lambda: status(nodes, "node-b", group) == "y"), why(nodes)
    assert description(nodes, "node-b", group) == "Algorithms"
    kept = nodes.exec("node-a", "grep", "-rl", f"Control: newgroup {group}",
                      "/var/spool/news/articles/control/newgroup")  # fmt: skip
    assert kept.stdout.strip()


def xref(nodes: PeeringNodes, node: str, message_id: str) -> dict[str, str]:
    """Where a card is filed on a node: channel -> article number, from its Xref."""
    token = nodes.find(node, message_id)
    if token is None:
        return {}
    filed = nodes.header(node, token, "Xref").split()[1:]
    return dict(entry.split(":", 1) for entry in filed)


def test_one_card_in_three_kinds_of_channel(
    peering_nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """Anoop's example (11-12): one card cross-posted to a library channel (signed by
    ISKME, which runs neither node), a subject channel and a type channel. node-b
    files it in all three and stores it once: one file with a name per channel."""
    nodes = peering_nodes
    tag = uuid.uuid4().hex[:8]
    library = f"ome.iskme.oercommons{tag}"
    subject = f"ome.compsci.algo{tag}"
    kind = f"ome.full_course.compsci{tag}"
    inject(nodes, "node-a", newgroup(libraries["iskme"], library, "ISKME: OER Commons"))
    nodes.exec("node-a", "ome-newgroup", subject, "Algorithms")
    nodes.exec("node-a", "ome-newgroup", kind, "Full courses: computer science")
    channels = (library, subject, kind)
    assert until(lambda: all(status(nodes, "node-b", g) for g in channels)), why(nodes)

    # innfeed misses a channel added in the second it last read tradspool.map
    time.sleep(2)
    card = f"<cross-{tag}@node-a.invalid>"
    nodes.exec("node-a", "inews", "-h", input_text=(
        f"Newsgroups: {','.join(channels)}\nFrom: test@node-a.invalid\n"
        f"Subject: Introduction to algorithms\nMessage-ID: {card}\n\nOne course.\n"
    ))  # fmt: skip
    assert until(lambda: set(xref(nodes, "node-b", card)) == set(channels)), (
        f"filed on node-b in: {xref(nodes, 'node-b', card)}\n{why(nodes)}"
    )

    files = [f"/var/spool/news/articles/{g.replace('.', '/')}/{number}"
             for g, number in xref(nodes, "node-b", card).items()]  # fmt: skip
    inodes = nodes.exec("node-b", "stat", "-c", "%i %h", *files).stdout.split("\n")
    assert len({line for line in inodes if line}) == 1, inodes
    assert inodes[0].split()[1] == "3", f"links of the stored card: {inodes}"


@pytest.mark.parametrize(
    ("group", "text", "reason"),
    [
        ("ome.odisee.physics", "Physics", "protected by the key"),
        ("ome.odisee", "Odisee", "protected by the key"),
        ("ome.math.2026", "2026", "only digits"),
        ("alt.spam", "Spam", "not a channel name"),
        ("ome.Upper", "Upper", "not a channel name"),
        ("ome", "Root", "not a channel name"),
        ("ome.shared.tab", "a\ttab", "one line"),
    ],
)
def test_ome_newgroup_refuses(
    peering_nodes: PeeringNodes, group: str, text: str, reason: str
) -> None:
    result = peering_nodes.exec("node-a", "ome-newgroup", group, text, check=False)
    assert result.returncode == 1
    assert reason in result.stderr
    assert status(peering_nodes, "node-a", group) is None


@pytest.mark.parametrize("name", ["ome.hogent.test", "ome.hogent"])
def test_a_protected_namespace_refuses_an_unsigned_newgroup(
    peering_nodes: PeeringNodes, name: str
) -> None:
    """A peer sends an unsigned newgroup for ome.hogent or ome.hogent.*, which HoGent
    protects: the rule of the library wins over the rule for ome.*."""
    nodes = peering_nodes
    group = new_group(name) if name != "ome.hogent" else name
    article = message(group)
    inject(nodes, "node-a", article)
    # controlchan names the message, not the group, when the signature check fails
    assert until(lambda: logged(nodes, "node-b", "pgpverify failed",
                                message_id(article))), why(nodes)  # fmt: skip
    time.sleep(SETTLE)
    assert status(nodes, "node-b", group) is None
    assert status(nodes, "node-a", group) is None


def test_a_library_creates_its_namespace_itself(
    peering_nodes: PeeringNodes, libraries: dict[str, Signer]
) -> None:
    """ome.iskme is protected like ome.iskme.*, so only a newgroup signed by ISKME
    creates it, and then on both nodes."""
    nodes = peering_nodes
    inject(nodes, "node-a", newgroup(libraries["iskme"], "ome.iskme", "ISKME"))
    assert until(lambda: status(nodes, "node-b", "ome.iskme") == "y"), why(nodes)


def test_a_newgroup_outside_ome_is_refused(peering_nodes: PeeringNodes) -> None:
    nodes = peering_nodes
    group = new_group("alt.test")
    inject(nodes, "node-a", message(group))
    assert until(lambda: logged(nodes, "node-a", f"control_newgroup, {group} ",
                                ", mail, ")), why(nodes)  # fmt: skip
    time.sleep(SETTLE)
    assert status(nodes, "node-a", group) is None
    assert status(nodes, "node-b", group) is None


def test_a_peer_cannot_make_a_channel_moderated(peering_nodes: PeeringNodes) -> None:
    """A moderated channel mails every card to a moderator instead of posting it, so
    one peer could stop a shared channel on every node. filter_innd.py refuses it."""
    nodes = peering_nodes
    group = new_group()
    nodes.exec("node-a", "ome-newgroup", group, "To keep open")
    assert until(lambda: status(nodes, "node-b", group) == "y"), why(nodes)
    moderated = message(group, "To keep open (Moderated)", extra="moderated")
    inject(nodes, "node-a", moderated)
    assert until(lambda: logged(nodes, "node-a", "OME channels are never moderated"))
    time.sleep(SETTLE)
    assert status(nodes, "node-a", group) == "y"
    assert status(nodes, "node-b", group) == "y"


@pytest.mark.parametrize("kind", ["rmgroup", "checkgroups"])
def test_a_peer_cannot_remove_a_shared_channel(
    peering_nodes: PeeringNodes, kind: str
) -> None:
    """Removing is never automatic: INN only mails the admin. A checkgroups is a full
    list, so an empty one would remove every channel of the hierarchy."""
    nodes = peering_nodes
    group = new_group()
    nodes.exec("node-a", "ome-newgroup", group, "To keep")
    assert until(lambda: status(nodes, "node-b", group) == "y"), why(nodes)
    body = f"{group} is no longer used.\n" if kind == "rmgroup" else "\n"
    # controlchan logs a checkgroups per hierarchy (^ome\..*$), not per group
    shown = (
        f"control_{kind}, {group} "
        if kind == "rmgroup"
        else r"control_checkgroups, ^ome\..*$"
    )

    def mailed() -> int:
        lines = log_of(nodes, "node-b").splitlines()
        return sum(shown in line and ", mail, " in line for line in lines)

    before = mailed()
    inject(nodes, "node-a", control(kind, group, body))
    assert until(lambda: mailed() > before), why(nodes)
    time.sleep(SETTLE)
    assert status(nodes, "node-b", group) == "y"
    assert status(nodes, "node-a", group) == "y"


# Logs in as the API user of node-a (its config is the secret of this test run) and
# posts a newgroup, once with an Approved header and once without. Prints the replies.
API_POST = """
import json, os, socket, sys
group = sys.argv[1]
user = json.load(open(os.environ["OME_CONFIG"]))["nntp_user"]
conn = socket.create_connection(("localhost", 119), timeout=10)
file = conn.makefile("rwb")
def say(line):
    file.write((line + "\\r\\n").encode()); file.flush()
    return file.readline().decode().strip()
replies = [file.readline().decode().strip(), say("MODE READER"),
           say("AUTHINFO USER " + user["username"]),
           say("AUTHINFO PASS " + user["password"])]
for approved in ("Approved: api@ome.example.org\\r\\n", ""):
    replies.append(say("POST"))
    file.write((
        "From: api@ome.example.org\\r\\nNewsgroups: ome.test\\r\\n"
        "Subject: cmsg newgroup " + group + "\\r\\n"
        "Control: newgroup " + group + "\\r\\n"
        + approved + "\\r\\nby the API user\\r\\n.\\r\\n").encode())
    file.flush()
    replies.append(file.readline().decode().strip())
print(json.dumps(replies))
"""


def test_the_api_user_cannot_create_a_channel(peering_nodes: PeeringNodes) -> None:
    """The API may post cards, not create channels: nnrpd refuses its Approved header,
    and INN ignores a newgroup without one ("would be unapproved")."""
    nodes = peering_nodes
    group = new_group("ome.api")
    replies = json.loads(nodes.exec("node-a", "python3", "-c", API_POST, group).stdout)
    assert replies[3].startswith("281"), f"the API user did not log in: {replies}"
    assert replies[5].startswith("441"), f"Approved was allowed: {replies}"
    assert until(lambda: logged(nodes, "node-a", f"skipping newgroup {group} ",
                                "would be unapproved")), replies  # fmt: skip
    time.sleep(SETTLE)
    assert status(nodes, "node-a", group) is None
    assert status(nodes, "node-b", group) is None
