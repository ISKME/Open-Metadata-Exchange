# ruff: noqa: INP001  # A script copied into the NNTP image, not a package
"""
Send every newsgroup and card of this node to its peers, for a peer that joins late.

innfeed only sends what arrives from now on. A new peer, or one that lost its disk,
would never get the older cards. This script hands them to innxmit, INN's own batch
sender, over the normal peering port (or the TLS sidecar), in two rounds:

1. The newgroup messages INN keeps in control.newgroup (expire.ctl keeps them
   forever). The peer checks each one with its own rules (control.ctl.local).
2. Every card. A card in a newsgroup the peer does not have is refused; a later round
   brings it, because the peer forgets a refused card (remembertrash: false). A card
   the peer already has costs only its Message-ID (streaming CHECK).

When it runs (#362):
1. Soon after the start, for a peer that never got a full round: a new peer in
   config.json. An unreachable peer is tried again every --retry seconds.
2. For every peer again after --interval seconds (a day by default): the safety net
   for a newsgroup that came later, or a peer that lost its data.
3. By hand: `ome-seed [PEER ...]` in the NNTP container sends everything now.

A newsgroup made by hand (ctlinnd newgroup) has no newgroup message, so it does not
reach a peer: the peer's admin creates it too, or its library sends a newgroup message.

The articles are found as files: the storage method is tradspool (storage.conf), where
a card posted to several newsgroups is one file with a hard link per newsgroup.

Runs as user news, like innd and innfeed (the entrypoint and ome-seed start it so). It
needs no config.json, which only root may read: it reads the peers from innfeed.conf,
so it reaches each peer exactly the way innfeed does, also through the TLS sidecar.
"""

from __future__ import annotations

import argparse
import fcntl
import os
import re
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path

INNFEED_CONF = Path("/etc/news/innfeed.conf")  # Rendered from config.json at start
ARTICLES = Path("/var/spool/news/articles")
OUTGOING = Path("/var/spool/news/outgoing")
# One file per peer: when its last full round ended
STATE = Path("/var/lib/news/ome-seed")
INNXMIT = "/usr/lib/news/bin/innxmit"
NOT_CARDS = {"control", "junk"}  # Top folders of the spool that hold no cards
CONNECT_TIMEOUT = 30  # seconds for innxmit to reach the peer
# Seconds for one batch. innxmit has no timeout once it is connected, so a peer that
# stops answering would hold up every other peer. A first round that hits the limit
# still gets further next time: the peer refuses what it already has.
SEND_TIMEOUT = 3600


@dataclass(frozen=True)
class Peer:
    name: str
    host: str
    port: int


def log(message: str) -> None:
    print(f"ome-seed: {message}", file=sys.stderr, flush=True)


PEER_BLOCK = re.compile(r"^peer\s+(\S+)\s*\{(.*?)^\}", re.MULTILINE | re.DOTALL)


def read_peers(innfeed_conf: str) -> list[Peer]:
    """The peers of innfeed.conf, with the host and port innfeed uses for each."""
    peers = []
    for name, block in PEER_BLOCK.findall(innfeed_conf):
        host = re.search(r"^\s*ip-name:\s*(\S+)", block, re.MULTILINE)
        port = re.search(r"^\s*port-number:\s*(\d+)", block, re.MULTILINE)
        if host:
            peers.append(Peer(name, host.group(1), int(port.group(1)) if port else 119))
    return peers


def _number(path: Path) -> int:
    return int(path.name) if path.name.isdigit() else 0


def newgroup_batch(articles: Path = ARTICLES) -> list[str]:
    """The stored newgroup messages, oldest first, relative to the spool."""
    folder = articles / "control" / "newgroup"
    if not folder.is_dir():
        return []
    files = sorted((p for p in folder.iterdir() if p.is_file()), key=_number)
    return [str(p.relative_to(articles)) for p in files]


def card_batch(articles: Path = ARTICLES) -> list[str]:
    """Every card once (not once per newsgroup), oldest first, relative to the spool."""
    seen: set[tuple[int, int]] = set()
    cards: list[tuple[float, str]] = []
    for top in sorted(articles.iterdir()) if articles.is_dir() else []:
        if not top.is_dir() or top.name in NOT_CARDS:
            continue
        for folder, _dirs, files in os.walk(top):
            for name in files:
                path = Path(folder, name)
                info = path.stat()
                if (info.st_dev, info.st_ino) in seen:
                    continue  # The same card, in another newsgroup (cross-posted)
                seen.add((info.st_dev, info.st_ino))
                cards.append((info.st_mtime, str(path.relative_to(articles))))
    return [name for _mtime, name in sorted(cards)]


def send(peer: Peer, lines: list[str], kind: str) -> bool:
    """Hand a batch to innxmit. True when innxmit got through all of it.

    innxmit removes the batch file when every article was sent or refused, and keeps it
    when it could not reach the peer or lost the connection.
    """
    if not lines:
        return True
    batch = OUTGOING / f"ome-seed-{peer.name}.{kind}"
    batch.write_text("\n".join(lines) + "\n")
    command = [
        INNXMIT,
        "-t",
        str(CONNECT_TIMEOUT),
        "-P",
        str(peer.port),
        peer.host,
        str(batch),
    ]
    try:
        result = subprocess.run(  # noqa: S603 - fixed program, arguments from innfeed.conf
            command, capture_output=True, text=True, check=False, timeout=SEND_TIMEOUT
        )
    except subprocess.TimeoutExpired:
        batch.unlink(missing_ok=True)
        log(
            f"{peer.name} ({peer.host}:{peer.port}) stopped answering: gave up on the "
            f"{kind} after {SEND_TIMEOUT} s, the next round tries again"
        )
        return False
    if batch.exists():
        batch.unlink()
        why = (
            result.stderr or result.stdout
        ).strip() or f"exit code {result.returncode}"
        log(
            f"could not send the {kind} to {peer.name} ({peer.host}:{peer.port}): {why}"
        )
        return False
    return True


def seed(peer: Peer, group_wait: float) -> bool:
    """One full round to one peer: the newgroups, a pause for the peer to create them,
    then the cards."""
    newgroups = newgroup_batch()
    if not send(peer, newgroups, "newgroups"):
        return False
    if newgroups:
        time.sleep(
            group_wait
        )  # The peer creates its newsgroups (controlchan) meanwhile
    cards = card_batch()
    if not send(peer, cards, "cards"):
        return False
    log(
        f"sent {len(newgroups)} newgroup messages and {len(cards)} cards to {peer.name}"
    )
    return True


def last_round(peer: Peer, state: Path = STATE) -> float | None:
    try:
        return float((state / peer.name).read_text())
    except (OSError, ValueError):
        return None


def is_due(peer: Peer, now: float, interval: float, state: Path = STATE) -> bool:
    """A peer that never got a full round, or whose last one is interval seconds ago."""
    done = last_round(peer, state)
    return done is None or now - done >= interval


def mark_done(peer: Peer, now: float, state: Path = STATE) -> None:
    state.mkdir(parents=True, exist_ok=True)
    (state / peer.name).write_text(f"{now}\n")


def run(peers: list[Peer], group_wait: float, *, interval: float | None) -> bool:
    """Seed the peers that are due (interval given), or all of them (by hand).
    One round at a time: the loop and a manual run never send at once."""
    STATE.mkdir(parents=True, exist_ok=True)
    ok = True
    with (STATE / ".lock").open("w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        for peer in peers:
            now = time.time()
            if interval is not None and not is_due(peer, now, interval):
                continue
            if seed(peer, group_wait):
                mark_done(peer, now)
            else:
                ok = False
    return ok


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="ome-seed",
        description="Send every newsgroup and card of this node to its peers (#362).",
    )
    parser.add_argument(
        "peers", nargs="*", help="peer names from config.json (all when empty)"
    )
    parser.add_argument("--loop", action="store_true", help="keep running next to innd")
    parser.add_argument(
        "--first-wait", type=float, default=30, help="seconds before the first round"
    )
    parser.add_argument(
        "--retry", type=float, default=300, help="seconds between checks"
    )
    parser.add_argument(
        "--interval", type=float, default=86400, help="seconds between full rounds"
    )
    parser.add_argument(
        "--group-wait", type=float, default=30,
        help="seconds for the peer to create the newsgroups, before the cards",
    )  # fmt: skip
    args = parser.parse_args(argv)

    if os.geteuid() == 0:
        log("run me as user news, not as root (ome-seed does that)")
        return 2
    peers = read_peers(INNFEED_CONF.read_text())
    if args.peers:
        unknown = sorted(set(args.peers) - {peer.name for peer in peers})
        if unknown:
            log(f"not a peer in config.json: {', '.join(unknown)}")
            return 2
        peers = [peer for peer in peers if peer.name in args.peers]

    if not args.loop:
        return 0 if run(peers, args.group_wait, interval=None) else 1

    time.sleep(args.first_wait)
    while True:
        try:
            run(peers, args.group_wait, interval=args.interval)
        except OSError as error:  # A full disk or a spool that changes: try next time
            log(f"round stopped, trying again in {args.retry:g} s: {error}")
        time.sleep(args.retry)


if __name__ == "__main__":
    sys.exit(main())
