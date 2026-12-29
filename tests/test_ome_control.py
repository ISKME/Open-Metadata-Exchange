"""
Tests for tools/ome_control: the signed newgroup messages of a library.

The nodes check these messages in tests/peering/test_signed_newgroups.py; here only
what the signer itself guarantees. Needs GnuPG on this machine.
"""

import shutil
import subprocess
from pathlib import Path

import pytest

from tools.ome_control.control import SIGNED_HEADERS, Signer, newgroup, resend

pytestmark = pytest.mark.skipif(shutil.which("gpg") is None, reason="needs gpg")


@pytest.fixture(scope="module")
def odisee(tmp_path_factory: pytest.TempPathFactory) -> Signer:
    signer = Signer(tmp_path_factory.mktemp("odisee"), "ome.odisee", "Odisee",
                    "ome@odisee.invalid")  # fmt: skip
    signer.make_key()
    return signer


def headers(article: str) -> dict[str, str]:
    head = article.split("\n\n", 1)[0]
    return {
        name: value.strip()
        for line in head.splitlines()
        if not line.startswith("\t")
        for name, _, value in [line.partition(":")]
    }


def test_the_key_has_the_namespace_as_its_only_user_id(odisee: Signer) -> None:
    listing = odisee.gpg("--with-colons", "--list-keys")
    user_ids = [line.split(":")[9] for line in listing.splitlines()
                if line.startswith("uid:")]  # fmt: skip
    assert user_ids == ["ome.odisee"]
    assert len(odisee.fingerprint()) == 40


def test_the_signature_covers_the_control_header(odisee: Signer) -> None:
    """pgpverify rebuilds the signed text from these headers: changing the group
    in Control afterwards must break the signature."""
    article = newgroup(odisee, "ome.odisee.physics", "Physics")
    found = headers(article)
    assert found["Control"] == "newgroup ome.odisee.physics"
    assert found["X-PGP-Sig"].endswith(",".join(SIGNED_HEADERS))
    assert "Control" in SIGNED_HEADERS


def test_the_signature_is_valid(odisee: Signer, tmp_path: Path) -> None:
    """Rebuild the signed text the way pgpverify does, and check it with gpg."""
    article = newgroup(odisee, "ome.odisee.physics", "Physics")
    head, body = article.split("\n\n", 1)
    found = headers(article)
    text = "X-Signed-Headers: " + ",".join(SIGNED_HEADERS) + "\n"
    text += "".join(f"{name}: {found[name]}\n" for name in SIGNED_HEADERS)
    text += "\n" + body
    version, _, _ = found["X-PGP-Sig"].partition(" ")
    lines = [line.strip() for line in head.splitlines() if line.startswith("\t")]
    signature = "-----BEGIN PGP SIGNATURE-----\n"
    signature += f"Version: {version.replace('_', ' ')}\n\n"
    signature += "\n".join(lines) + "\n-----END PGP SIGNATURE-----\n"
    (tmp_path / "text").write_text(text)
    (tmp_path / "text.asc").write_text(signature)
    result = subprocess.run(  # noqa: S603 - fixed arguments, no shell
        [shutil.which("gpg") or "gpg", "--homedir", str(odisee.gnupghome),
         "--verify", str(tmp_path / "text.asc"), str(tmp_path / "text")],
        capture_output=True, text=True, check=False,
    )  # fmt: skip
    assert result.returncode == 0, result.stderr


@pytest.mark.parametrize("group", ["ome.hogent.physics", "ome", "ome.odiseex.a"])
def test_a_group_outside_the_namespace_is_not_signed(
    odisee: Signer, group: str
) -> None:
    with pytest.raises(ValueError, match="not in the namespace"):
        newgroup(odisee, group, "not ours")


def test_the_namespace_itself_is_signed(odisee: Signer) -> None:
    """control.ctl.local protects ome.odisee as well as ome.odisee.*, so its library
    must be able to create it."""
    assert "Control: newgroup ome.odisee" in newgroup(odisee, "ome.odisee", "Odisee")


def test_a_part_of_only_digits_is_not_signed(odisee: Signer) -> None:
    with pytest.raises(ValueError, match="only digits"):
        newgroup(odisee, "ome.odisee.2026", "INN refuses it")


def test_resend_is_one_rnews_batch_of_newgroups(odisee: Signer) -> None:
    """rnews reads several articles from one input only with a "#! rnews <bytes>"
    line before each; the byte count must be exact."""
    batch = resend(odisee, {"ome.odisee.b": "B", "ome.odisee.a": "A"})
    articles = []
    rest = batch.encode()
    while rest:
        line, _, rest = rest.partition(b"\n")
        size = int(line.removeprefix(b"#! rnews "))
        articles.append(rest[:size].decode())
        rest = rest[size:]
    assert [headers(a)["Control"] for a in articles] == [
        "newgroup ome.odisee.a",
        "newgroup ome.odisee.b",
    ]
    assert "Université" in resend(odisee, {"ome.odisee.c": "Université"})
