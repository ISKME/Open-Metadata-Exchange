# ruff: noqa: INP001  # A script copied into the NNTP image, not a package
"""
Create a channel that any agreed peer may create: an unsigned newgroup message (#506).

    docker compose exec nntp-server ome-newgroup ome.compsci.algo "Algorithms"

The message goes to innd like an article from a peer (rnews). This node creates the
channel, and innfeed passes the message on, so every peer creates it too (rule
"newgroup:*:ome.*:doit" in control.ctl.local). INN keeps the message, so a peer that
joins later gets the channel as well (seeding, #362).

A namespace of a library in "libraries" in config.json is protected by its key: a
channel there needs a newgroup signed by that library (tools/ome_control). This script
refuses such a name at once, instead of sending a message every node would refuse.

Runs as user news (ome-newgroup starts it so). It reads no config.json: the protected
namespaces come from control.ctl.local, the name of this node from inn.conf.
"""

from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
import time
import uuid
from datetime import UTC, datetime
from email.utils import format_datetime
from pathlib import Path

CONTROL_CTL_LOCAL = Path("/etc/news/control.ctl.local")
INN_CONF = Path("/etc/news/inn.conf")
ACTIVE = Path("/var/lib/news/active")
RNEWS = "/usr/lib/news/bin/rnews"
BOUNDARY = "ome-newgroup"
WAIT = 15  # seconds for this node to create the channel

# A channel name: ome., then lowercase parts of letters, digits, "+", "-" or "_".
# Stricter than INN, so a name is the same on every node and safe in every file.
GROUP = re.compile(r"ome(\.[a-z0-9][a-z0-9+_-]*)+")
MAX_DESCRIPTION = 200  # characters; one line in INN's newsgroups file
# "newgroup:*:ome.odisee|ome.odisee.*:verify-ome.odisee": the namespace and its channels
PROTECTED = re.compile(r"^newgroup:\*:(\S+)\|\1\.\*:verify-", re.MULTILINE)
PATHHOST = re.compile(r"^pathhost:\s*(\S+)", re.MULTILINE)


class NewgroupError(ValueError):
    """The channel cannot be created this way; the message says why."""


def protected_namespaces(control_ctl_local: str) -> list[str]:
    """The namespaces that only a signed newgroup may create channels in."""
    return PROTECTED.findall(control_ctl_local)


def check(group: str, description: str, protected: list[str]) -> None:
    if not GROUP.fullmatch(group) or len(group) > 120:
        msg = (
            f"{group!r} is not a channel name: ome., then parts of lowercase letters, "
            "digits, '+', '-' or '_', separated by dots (such as ome.compsci.algo)"
        )
        raise NewgroupError(msg)
    if any(part.isdigit() for part in group.split(".")):
        msg = (
            f"{group!r} has a part of only digits, which INN refuses: add a letter "
            "(such as ome.math.y2026)"
        )
        raise NewgroupError(msg)
    for namespace in protected:
        if group == namespace or group.startswith(namespace + "."):
            msg = (
                f"{namespace} and {namespace}.* are protected by the key of its "
                f"library: create {group} with a newgroup signed by that library "
                "(tools/ome_control)"
            )
            raise NewgroupError(msg)
    if not description.strip() or len(description) > MAX_DESCRIPTION:
        msg = f"the description must be 1 to {MAX_DESCRIPTION} characters"
        raise NewgroupError(msg)
    if any(char in description for char in "\t\r\n"):
        msg = "the description must be one line, without tabs"
        raise NewgroupError(msg)


def article(group: str, description: str, host: str) -> str:
    """An unsigned newgroup message, in the same form as the signed one."""
    now = format_datetime(datetime.now(UTC).replace(microsecond=0))
    stamp = f"{int(time.time())}.{uuid.uuid4().hex[:8]}"
    body = (
        "This is a MIME NetNews control message.\n"
        f"--{BOUNDARY}\n"
        "Content-Type: text/plain; charset=UTF-8\n\n"
        f"{group} is a newsgroup on the Open Metadata Exchange.\n\n"
        f"--{BOUNDARY}\n"
        "Content-Type: application/news-groupinfo; charset=UTF-8\n\n"
        "For your newsgroups file:\n"
        f"{group}\t{description}\n\n"
        f"--{BOUNDARY}--\n"
    )
    headers = [
        "Path: not-for-mail",
        f"From: OME node <news@{host}>",
        f"Approved: news@{host}",
        f"Newsgroups: {group}",
        f"Subject: cmsg newgroup {group}",
        f"Control: newgroup {group}",
        f"Message-ID: <newgroup-{stamp}@{host}>",
        f"Date: {now}",
        f"Injection-Date: {now}",
        "MIME-Version: 1.0",
        f'Content-Type: multipart/mixed; boundary="{BOUNDARY}"',
        "Content-Transfer-Encoding: 8bit",
    ]
    return "\n".join(headers) + "\n\n" + body


def has_group(group: str) -> bool:
    lines = ACTIVE.read_text().splitlines()
    return any(line.split(maxsplit=1)[:1] == [group] for line in lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="ome-newgroup",
        description="Create a channel that any agreed peer may create (#506).",
    )
    parser.add_argument("group", help="such as ome.compsci.algo")
    parser.add_argument("description", help="one line, such as 'Algorithms'")
    args = parser.parse_args(argv)

    if os.geteuid() == 0:
        print("ome-newgroup: run me as user news, not root", file=sys.stderr)
        return 2
    try:
        check(
            args.group,
            args.description,
            protected_namespaces(CONTROL_CTL_LOCAL.read_text()),
        )
    except NewgroupError as error:
        print(f"ome-newgroup: {error}", file=sys.stderr)
        return 1
    host = PATHHOST.search(INN_CONF.read_text())
    message = article(
        args.group, args.description, host.group(1) if host else "localhost"
    )
    result = subprocess.run(  # noqa: S603 - fixed program, the message on stdin
        [RNEWS], input=message, capture_output=True, text=True, check=False
    )
    if result.returncode != 0:
        print(
            f"ome-newgroup: rnews refused it: {result.stderr.strip()}", file=sys.stderr
        )
        return 1
    for _ in range(WAIT):
        if has_group(args.group):
            print(
                f"Created {args.group}; the peers create it when they get the message."
            )
            return 0
        time.sleep(1)
    print(
        f"ome-newgroup: sent, but {args.group} is not here after {WAIT} s: "
        "see `docker compose logs nntp-server`",
        file=sys.stderr,
    )
    return 1


if __name__ == "__main__":
    sys.exit(main())
