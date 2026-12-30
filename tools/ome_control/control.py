"""
Signed newgroup messages for OME newsgroups.

A library signs the control messages for its own namespace (for example ome.odisee)
with its PGP key. A node that trusts that key for that namespace ("libraries" in
config.json) creates the group: INN's controlchan checks the signature with
pgpverify.

The format is the one INN's pgpverify checks, as made by Julien Élie's signcontrol
(https://github.com/Julien-Elie/usenet-signcontrol). Unlike signcontrol, this tool
asks no questions, calls gpg without a shell, and never puts a passphrase on the
command line. It runs where the private key is (the library's admin machine), never
in the node's images.
"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
import tempfile
import time
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from email.utils import format_datetime
from pathlib import Path

# The headers that the signature covers, in the order pgpverify rebuilds them.
SIGNED_HEADERS = ("Subject", "Control", "Message-ID", "Date", "Injection-Date", "From")
BOUNDARY = "signcontrol"


class GpgError(RuntimeError):
    """GnuPG is missing or one of its commands failed."""


@dataclass(frozen=True)
class Signer:
    """The PGP key of one library, kept in its own GnuPG home folder.

    The key has one user ID: the namespace. Nodes check that in library_keys.py,
    and control.ctl.local trusts it as verify-<namespace>.
    """

    gnupghome: Path
    namespace: str  # Such as ome.odisee: the user ID of the key
    name: str  # The library, shown in From
    mail: str  # Address in From and Approved

    @property
    def host(self) -> str:
        """Right part of the Message-IDs."""
        return self.mail.rpartition("@")[2] or "ome.invalid"

    def gpg(self, *args: str, stdin: str | None = None) -> str:
        gpg = shutil.which("gpg")
        if gpg is None:
            msg = "GnuPG (gpg) is not installed"
            raise GpgError(msg)
        result = subprocess.run(  # noqa: S603 - argument list, no shell
            [gpg, "--homedir", str(self.gnupghome), "--batch", "--yes", *args],
            input=stdin, capture_output=True, text=True, check=False,
        )  # fmt: skip
        if result.returncode != 0:
            msg = f"gpg {' '.join(args)} failed:\n{result.stderr}"
            raise GpgError(msg)
        return result.stdout

    def make_key(self, passphrase: str = "") -> None:
        """An RSA signing key: GnuPG 1.4, which INN uses to verify, has no Ed25519."""
        self.gnupghome.mkdir(mode=0o700, parents=True, exist_ok=True)
        self.gpg(
            "--pinentry-mode", "loopback", "--passphrase-fd", "0",
            "--quick-generate-key", self.namespace, "rsa3072", "sign", "never",
            stdin=passphrase + "\n",
        )  # fmt: skip

    def public_key(self) -> str:
        """The public key in ASCII armor, for "public_key" in config.json."""
        return self.gpg("--armor", "--export", f"={self.namespace}")

    def fingerprint(self) -> str:
        """The fingerprint of the primary key, for "fingerprint" in config.json."""
        listing = self.gpg("--with-colons", "--list-keys", f"={self.namespace}")
        return next(
            line.split(":")[9] for line in listing.splitlines()
            if line.startswith("fpr:")
        )  # fmt: skip

    def sign(self, text: str, passphrase: str | None = None) -> tuple[str, list[str]]:
        """A detached signature of text: the version token and the base64 lines."""
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp) / "article.txt"
            data.write_bytes(text.encode("utf-8"))
            args = ["--emit-version", "--armor", "--detach-sign"]
            args += ["--local-user", f"={self.namespace}", "--output", "-"]
            stdin = None
            if passphrase is not None:
                args = ["--pinentry-mode", "loopback", "--passphrase-fd", "0", *args]
                stdin = passphrase + "\n"
            armor = self.gpg(*args, str(data), stdin=stdin)
        version = "GnuPG"
        lines = []
        for line in armor.splitlines():
            if line.startswith("Version:"):
                version = line.removeprefix("Version:").strip().replace(" ", "_")
            elif line and not line.startswith(("-----", "Comment:")):
                lines.append(line)
        return version, lines


@dataclass(frozen=True)
class Control:
    """The parts of a control message that differ per kind."""

    newsgroups: str
    subject: str
    control: str
    content_type: str
    body: str


def _now() -> str:
    return format_datetime(datetime.now(UTC).replace(microsecond=0))


def _normalize(text: str) -> str:
    """pgpverify strips spaces and tabs at the end of every line before it verifies."""
    return re.sub(r"[ \t]+\n", "\n", text)


def signed_article(
    signer: Signer, control: Control, passphrase: str | None = None
) -> str:
    """A complete control message, signed in pgpverify's format."""
    kind = control.control.split(maxsplit=1)[0]
    stamp = f"{int(time.time())}.{uuid.uuid4().hex[:8]}"
    now = _now()
    signed = {
        "Subject": control.subject,
        "Control": control.control,
        "Message-ID": f"<{kind}-{stamp}@{signer.host}>",
        "Date": now,
        "Injection-Date": now,
        "From": f"{signer.name} <{signer.mail}>",
    }
    body = _normalize(control.body)
    text = "X-Signed-Headers: " + ",".join(SIGNED_HEADERS) + "\n"
    text += "".join(f"{name}: {signed[name]}\n" for name in SIGNED_HEADERS)
    text += "\n" + body
    version, signature = signer.sign(text, passphrase)

    headers = [f"{name}: {signed[name]}" for name in SIGNED_HEADERS]
    headers += [
        f"Approved: {signer.mail}",
        f"Newsgroups: {control.newsgroups}",
        # Not signed: every server that relays the article adds itself to Path.
        "Path: not-for-mail",
        "MIME-Version: 1.0",
        f"Content-Type: {control.content_type}",
        "Content-Transfer-Encoding: 8bit",
        f"X-PGP-Sig: {version} {','.join(SIGNED_HEADERS)}",
    ]
    headers += [f"\t{line}" for line in signature]
    return "\n".join(headers) + "\n\n" + body


def _check_group(signer: Signer, group: str) -> None:
    if group != signer.namespace and not group.startswith(signer.namespace + "."):
        msg = f"{group} is not in the namespace of {signer.name} ({signer.namespace}.*)"
        raise ValueError(msg)
    if any(part.isdigit() for part in group.split(".")):
        msg = f"{group} has a part of only digits, which INN refuses"
        raise ValueError(msg)


def newgroup(signer: Signer, group: str, description: str, **kw: str) -> str:
    """Create group on every node that trusts this signer for its namespace."""
    _check_group(signer, group)
    body = (
        "This is a MIME NetNews control message.\n"
        f"--{BOUNDARY}\n"
        "Content-Type: text/plain; charset=UTF-8\n\n"
        f"{group} is a newsgroup of {signer.name} on the Open Metadata Exchange.\n\n"
        f"--{BOUNDARY}\n"
        "Content-Type: application/news-groupinfo; charset=UTF-8\n\n"
        "For your newsgroups file:\n"
        f"{group}\t{description}\n\n"
        f"--{BOUNDARY}--\n"
    )
    control = Control(
        group, f"cmsg newgroup {group}", f"newgroup {group}",
        f'multipart/mixed; boundary="{BOUNDARY}"', body,
    )  # fmt: skip
    return signed_article(signer, control, **kw)


def resend(signer: Signer, groups: dict[str, str], **kw: str) -> str:
    """A signed newgroup for every group, as one rnews batch, for nodes that missed one.

    Not checkgroups: a checkgroups is the full list of the namespace, and every node
    removes the groups that are not on it, so one incomplete list would remove a group
    on every node. A newgroup only adds; a node that has the group changes nothing.
    """
    if not groups:
        msg = "resend needs at least one group"
        raise ValueError(msg)
    articles = [newgroup(signer, g, text, **kw) for g, text in sorted(groups.items())]
    return "".join(f"#! rnews {len(a.encode())}\n{a}" for a in articles)


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        prog="python -m tools.ome_control",
        description="Make the PGP key of a library and sign its newgroup messages.",
    )
    parser.add_argument(
        "--homedir", type=Path, required=True, help="GnuPG folder with the private key"
    )
    parser.add_argument("--namespace", required=True, help="such as ome.odisee")
    parser.add_argument("--name", required=True, help="the library, such as Odisee")
    parser.add_argument("--mail", required=True, help="contact address of the admin")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("make-key", help="create the key (once per library)")
    sub.add_parser("public-key", help="print the public key for config.json")
    sub.add_parser("fingerprint", help="print the fingerprint for config.json")
    new = sub.add_parser("newgroup", help="print a signed newgroup message")
    new.add_argument("group")
    new.add_argument("description")
    again = sub.add_parser("resend", help="print signed newgroups for all groups")
    again.add_argument("groups", nargs="+", metavar="GROUP=DESCRIPTION")
    args = parser.parse_args(argv)
    signer = Signer(args.homedir, args.namespace, args.name, args.mail)
    try:
        if args.command == "make-key":
            signer.make_key()
        elif args.command == "public-key":
            sys.stdout.write(signer.public_key())
        elif args.command == "fingerprint":
            print(signer.fingerprint())
        elif args.command == "newgroup":
            sys.stdout.write(newgroup(signer, args.group, args.description))
        else:
            pairs = dict(item.partition("=")[::2] for item in args.groups)
            sys.stdout.write(resend(signer, pairs))
    except (GpgError, ValueError) as error:
        parser.exit(1, f"{error}\n")
