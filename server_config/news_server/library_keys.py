# ruff: noqa: INP001  # A script copied into the NNTP image, not a package
"""
Check the libraries in config.json and build the keyring of their public keys.

A library signs the newgroup messages of its own namespace (such as
ome.odisee) with its PGP key. INN's controlchan checks them with pgpverify against the
keyring in /etc/news/pgp, and control.ctl.local (rendered from the same config.json)
trusts each key only for its own namespace.

controlchan only compares the user ID of the signing key with the rule, so this
script makes sure that each user ID belongs to exactly one pinned key: every key must
match its fingerprint in config.json and carry exactly one user ID, its namespace.

Runs as root in the NNTP container at every start, before the templates are rendered.
The keyring is built again each time, so a library removed from config.json is no
longer trusted. Exits with 1 and a clear message when something is wrong.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

GPG = "gpg1"  # Debian builds INN with gpg=/usr/bin/gpg1: pgpverify reads its keyring
KEYRING_DIR = Path("/etc/news/pgp")  # <pathetc>/pgp, where pgpverify looks
# Lower case labels separated by dots, at least two (ome.odisee): a library never owns
# a whole top-level hierarchy. No "*", ":" or spaces, so it is safe in control.ctl.
NAMESPACE = re.compile(r"[a-z0-9][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+")
FINGERPRINT = re.compile(r"[0-9A-F]{40}")


class ConfigError(ValueError):
    """config.json has a library that the node cannot trust."""


@dataclass(frozen=True)
class Library:
    name: str
    namespace: str
    fingerprint: str
    public_key: str


def libraries(config: dict) -> list[Library]:
    """The libraries of config.json, checked. No "libraries" block: none."""
    entries = config.get("libraries", [])
    if not isinstance(entries, list):
        msg = '"libraries" in config.json must be a list'
        raise ConfigError(msg)
    result = []
    for number, entry in enumerate(entries, start=1):
        where = f"library {number} in config.json"
        if not isinstance(entry, dict):
            msg = f"{where} must be an object"
            raise ConfigError(msg)
        missing = [
            key
            for key in ("name", "namespace", "fingerprint", "public_key")
            if not isinstance(entry.get(key), str) or not entry[key].strip()
        ]
        if missing:
            msg = f"{where} misses {', '.join(missing)}"
            raise ConfigError(msg)
        # The name is rendered into control.ctl.local: a line break would add rules.
        if not entry["name"].isprintable():
            msg = f"{where}: name must not contain line breaks or control characters"
            raise ConfigError(msg)
        namespace = entry["namespace"]
        if not NAMESPACE.fullmatch(namespace):
            msg = (
                f"{where} ({entry['name']}): namespace '{namespace}' must be lower "
                "case labels separated by dots, at least two, like ome.odisee"
            )
            raise ConfigError(msg)
        fingerprint = entry["fingerprint"].replace(" ", "").upper()
        if not FINGERPRINT.fullmatch(fingerprint):
            msg = (
                f"{where} ({entry['name']}): fingerprint must be 40 hexadecimal digits"
            )
            raise ConfigError(msg)
        result.append(
            Library(entry["name"], namespace, fingerprint, entry["public_key"])
        )
    _check_no_overlap(result)
    return result


def _check_no_overlap(found: list[Library]) -> None:
    """One owner per namespace: in control.ctl the last matching rule wins, so an
    ome.odisee.physics next to ome.odisee would depend on the order of the rules."""
    for library in found:
        for other in found:
            if other is library:
                continue
            if library.namespace == other.namespace or library.namespace.startswith(
                other.namespace + "."
            ):
                msg = (
                    f"namespace {library.namespace} ({library.name}) overlaps with "
                    f"{other.namespace} ({other.name}): each namespace has one owner"
                )
                raise ConfigError(msg)
        if any(o.fingerprint == library.fingerprint for o in found if o is not library):
            msg = f"the key of {library.name} is also used by another library"
            raise ConfigError(msg)


def _gpg(homedir: Path, *args: str, stdin: str | None = None) -> str:
    result = subprocess.run(  # noqa: S603 - argument list, no shell
        [GPG, "--homedir", str(homedir), "--batch", "--no-tty", *args],
        input=stdin, capture_output=True, text=True, check=False,
    )  # fmt: skip
    if result.returncode != 0:
        msg = f"{GPG} {' '.join(args)} failed:\n{result.stderr}"
        raise ConfigError(msg)
    return result.stdout


def check_key(library: Library) -> None:
    """The public key is one key with the pinned fingerprint and one user ID: the
    namespace. Checked in a throw-away keyring, before it is trusted."""
    with tempfile.TemporaryDirectory() as tmp:
        home = Path(tmp)
        _gpg(home, "--import", stdin=library.public_key)
        listing = _gpg(
            home, "--with-colons", "--fixed-list-mode", "--fingerprint", "--list-keys"
        )
    fingerprints = [line.split(":")[9] for line in listing.splitlines()
                    if line.startswith("fpr:")]  # fmt: skip
    user_ids = [line.split(":")[9] for line in listing.splitlines()
                if line.startswith("uid:")]  # fmt: skip
    keys = [line for line in listing.splitlines() if line.startswith("pub:")]
    if len(keys) != 1:
        msg = f"the public_key of {library.name} must hold one key, found {len(keys)}"
        raise ConfigError(msg)
    # The first fpr line is the primary key; later ones are its subkeys.
    if not fingerprints or fingerprints[0] != library.fingerprint:
        found = fingerprints[0] if fingerprints else "none"
        msg = (
            f"the public_key of {library.name} has fingerprint {found}, "
            f"config.json pins {library.fingerprint}"
        )
        raise ConfigError(msg)
    if user_ids != [library.namespace]:
        msg = (
            f"the key of {library.name} must have exactly one user ID, its namespace "
            f"'{library.namespace}'; found {user_ids}"
        )
        raise ConfigError(msg)


def build_keyring(found: list[Library], target: Path = KEYRING_DIR) -> None:
    """Replace the keyring with the keys of these libraries: owned by root, readable
    by news (pgpverify runs as news), so only the admin changes who is trusted."""
    for library in found:
        check_key(library)
    fresh = Path(tempfile.mkdtemp(prefix="pgp.", dir=target.parent))
    try:
        for library in found:
            _gpg(fresh, "--import", stdin=library.public_key)
        if target.exists():
            shutil.rmtree(target)
        fresh.rename(target)
    except BaseException:
        shutil.rmtree(fresh, ignore_errors=True)
        raise
    target.chmod(0o755)
    for path in target.iterdir():
        if path.is_file():
            path.chmod(0o644)


def main() -> None:
    config_path = Path(os.environ.get("OME_CONFIG", "/run/secrets/ome_config"))
    try:
        config = json.loads(config_path.read_text())
        found = libraries(config)
        build_keyring(found)
    except (OSError, json.JSONDecodeError, ConfigError) as error:
        print(f"Library keys: {error}", file=sys.stderr)
        sys.exit(1)
    names = ", ".join(f"{lib.name} ({lib.namespace}.*)" for lib in found) or "none"
    print(f"Library keys: trusted for signed newgroups: {names}")


if __name__ == "__main__":
    main()
