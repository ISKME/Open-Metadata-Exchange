"""Unit tests for innd's article filter (#506), in
server_config/news_server/filter/filter_innd.py. The peering tests check that innd
loads it and refuses with it."""

import importlib.util
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
_spec = importlib.util.spec_from_file_location(
    "filter_innd", ROOT / "server_config" / "news_server" / "filter" / "filter_innd.py"
)
assert _spec is not None
assert _spec.loader is not None
filter_innd = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = filter_innd
_spec.loader.exec_module(filter_innd)

REFUSED = "OME channels are never moderated"


@pytest.mark.parametrize(
    "control",
    ["newgroup ome.x moderated", "NEWGROUP ome.x Moderated", "  newgroup ome.x m"],
)
def test_a_newgroup_that_asks_for_moderation_is_refused(control: str) -> None:
    assert filter_innd.refusal(control) == REFUSED


@pytest.mark.parametrize(
    "control",
    [
        "",
        "newgroup ome.x",
        "newgroup ome.x unmoderated",
        "rmgroup ome.x",
        "cancel <a@b>",
    ],
)
def test_anything_else_is_accepted(control: str) -> None:
    assert filter_innd.refusal(control) == ""


def test_innd_gives_header_values_as_bytes() -> None:
    """innd passes memoryviews, and None for a missing header."""
    art = {"Control": memoryview(b"newgroup ome.x moderated")}
    assert filter_innd.InndFilter().filter_art(art) == REFUSED
    assert filter_innd.InndFilter().filter_art({"Control": None}) == ""
    assert filter_innd.InndFilter().filter_art({}) == ""
