# ruff: noqa: INP001  # Loaded by innd from /etc/news/filter, not a package
"""
innd's article filter: innd calls InndFilter.filter_art for every article it gets, from
a peer, from rnews or from a local post, before it stores the article. A non-empty
return value refuses the article with that reason. See INN's hook-python documentation.

OME (#506): any agreed peer may create a channel under ome.* (control.ctl.local). A
newgroup message can also change an existing channel to moderated: then every card
posted to it is mailed to a moderator instead, and the channel stops on every node.
OME has no moderated channels, so refuse a newgroup that asks for one, signed or not.
"unmoderated" stays allowed: it is how an admin turns a channel back.
"""

from __future__ import annotations

import re

# "newgroup GROUP" or "newgroup GROUP moderated": the word after the group, if any.
NEWGROUP = re.compile(r"\s*newgroup\s+\S+\s+(\S+)", re.IGNORECASE)


def text(value: object) -> str:
    """innd gives header values as memoryview (bytes); tests give str."""
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    return bytes(value).decode("utf-8", errors="replace")  # type: ignore[call-overload]


def refusal(control: str) -> str:
    """Why an article with this Control header is refused, or "" to accept it."""
    match = NEWGROUP.match(control)
    if match and match.group(1).lower() != "unmoderated":
        return "OME channels are never moderated"
    return ""


class InndFilter:
    """The object innd calls (set_filter_hook below)."""

    def filter_art(self, art: dict[str, object]) -> str:
        return refusal(text(art.get("Control")))

    def filter_messageid(self, _msgid: object) -> str:
        return ""

    def filter_mode(self, _oldmode: object, _newmode: object, _reason: object) -> None:
        return None

    def filter_before_reload(self) -> None:
        return None

    def filter_close(self) -> None:
        return None


try:
    import INN  # type: ignore[import-not-found]  # Only exists inside innd
except ImportError:  # In the unit tests
    INN = None
if INN is not None:
    INN.set_filter_hook(InndFilter())
