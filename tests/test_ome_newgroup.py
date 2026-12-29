"""Unit tests for ome-newgroup (server_config/news_server/ome_newgroup.py, #506):
which channel names it accepts, and the message it builds. The peering tests run it on
a node."""

import importlib.util
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
_spec = importlib.util.spec_from_file_location(
    "ome_newgroup", ROOT / "server_config" / "news_server" / "ome_newgroup.py"
)
assert _spec is not None
assert _spec.loader is not None
ome_newgroup = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = ome_newgroup
_spec.loader.exec_module(ome_newgroup)

CONTROL_CTL_LOCAL = """\
newgroup:*:ome.*:doit
## Odisee
newgroup:*:ome.odisee|ome.odisee.*:verify-ome.odisee
checkgroups:*:ome.odisee.*:mail
## HoGent
newgroup:*:ome.hogent|ome.hogent.*:verify-ome.hogent
"""
PROTECTED = ["ome.odisee", "ome.hogent"]


def test_the_protected_namespaces_come_from_the_verify_rules() -> None:
    assert ome_newgroup.protected_namespaces(CONTROL_CTL_LOCAL) == PROTECTED


@pytest.mark.parametrize(
    "group",
    [
        "ome.compsci",
        "ome.compsci.algo",
        "ome.math.predicate_calc",
        "ome.a-b+c",
        "ome.y2026",
    ],
)
def test_a_channel_name_is_accepted(group: str) -> None:
    ome_newgroup.check(group, "A channel", PROTECTED)


@pytest.mark.parametrize(
    ("group", "reason"),
    [
        ("ome", "not a channel name"),
        ("alt.test", "not a channel name"),
        ("ome.", "not a channel name"),
        ("ome..x", "not a channel name"),
        ("ome.Compsci", "not a channel name"),
        ("ome.comp sci", "not a channel name"),
        ("ome.x\nControl: rmgroup ome.x", "not a channel name"),
        ("ome.math.2026", "only digits"),
        ("ome.2026.math", "only digits"),
        ("ome.odisee", "protected by the key"),
        ("ome.odisee.math", "protected by the key"),
        ("ome.hogent.x.y", "protected by the key"),
    ],
)
def test_a_channel_name_is_refused(group: str, reason: str) -> None:
    with pytest.raises(ome_newgroup.NewgroupError, match=reason):
        ome_newgroup.check(group, "A channel", PROTECTED)


def test_a_namespace_that_only_starts_the_same_is_not_protected() -> None:
    ome_newgroup.check("ome.odiseeplus.x", "A channel", PROTECTED)


@pytest.mark.parametrize("description", ["", " ", "a\tb", "a\nb", "x" * 201])
def test_a_description_is_refused(description: str) -> None:
    with pytest.raises(ome_newgroup.NewgroupError):
        ome_newgroup.check("ome.compsci", description, PROTECTED)


def test_the_message_is_an_unsigned_newgroup_with_its_description() -> None:
    article = ome_newgroup.article("ome.compsci.algo", "Algorithms é", "node-a")
    head, body = article.split("\n\n", 1)
    assert "Control: newgroup ome.compsci.algo" in head.splitlines()
    assert "Approved: news@node-a" in head.splitlines()
    assert "X-PGP-Sig" not in head
    assert "ome.compsci.algo\tAlgorithms é" in body.splitlines()
