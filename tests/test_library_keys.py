"""
Tests for server_config/news_server/library_keys.py: which library keys a node trusts.

The checks of config.json need nothing. The key checks need GnuPG on this machine:
they use gpg instead of the image's gpg1, whose --with-colons output is the same.
"""

import importlib.util
import shutil
from pathlib import Path

import pytest

from tools.ome_control.control import Signer

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location(
    "library_keys", ROOT / "server_config/news_server/library_keys.py"
)
assert _spec is not None
assert _spec.loader is not None
library_keys = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(library_keys)

needs_gpg = pytest.mark.skipif(shutil.which("gpg") is None, reason="needs gpg")
FINGERPRINT = "A" * 40


def entry(**changes: str) -> dict[str, str]:
    base = {
        "name": "Odisee",
        "namespace": "ome.odisee",
        "fingerprint": FINGERPRINT,
        "public_key": "-----BEGIN PGP PUBLIC KEY BLOCK-----",
    }
    return base | changes


def test_no_libraries_block_trusts_nobody() -> None:
    assert library_keys.libraries({}) == []


def test_fingerprint_with_spaces_and_lower_case_is_accepted() -> None:
    spaced = " ".join(["aaaa"] * 10)
    (found,) = library_keys.libraries({"libraries": [entry(fingerprint=spaced)]})
    assert found.fingerprint == FINGERPRINT


def test_a_name_with_spaces_and_accents_is_accepted() -> None:
    name = "Hogeschool Gent, Bibliothèque Ünïversité"
    (found,) = library_keys.libraries({"libraries": [entry(name=name)]})
    assert found.name == name


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"namespace": "ome"}, "at least two"),  # a whole top-level hierarchy
        ({"namespace": "ome.*"}, "namespace"),  # would trust every group
        ({"namespace": "ome.odisee:doit"}, "namespace"),  # would break control.ctl
        ({"namespace": "ome.Odisee"}, "lower"),
        ({"fingerprint": "ABC"}, "40 hexadecimal"),
        ({"public_key": " "}, "misses public_key"),
        # The name is rendered into control.ctl.local: a line break would add rules.
        ({"name": "HoGent\nnewgroup:*:*:doit"}, "control characters"),
        ({"name": "HoGent\rrmgroup:*:*:doit"}, "control characters"),
    ],
)
def test_a_wrong_library_stops_the_node(changes: dict[str, str], message: str) -> None:
    with pytest.raises(library_keys.ConfigError, match=message):
        library_keys.libraries({"libraries": [entry(**changes)]})


@pytest.mark.parametrize(
    "other",
    [
        entry(name="Physics", namespace="ome.odisee.physics", fingerprint="B" * 40),
        entry(name="Twin", fingerprint="B" * 40),
        entry(name="HoGent", namespace="ome.hogent"),  # same key, other namespace
    ],
    ids=["nested_namespace", "same_namespace", "same_key"],
)
def test_each_namespace_and_key_has_one_owner(other: dict[str, str]) -> None:
    with pytest.raises(library_keys.ConfigError, match=r"overlaps|also used"):
        library_keys.libraries({"libraries": [entry(), other]})


# The key checks: a real key, made with the same signer that libraries use.


@pytest.fixture(scope="module")
def odisee(tmp_path_factory: pytest.TempPathFactory) -> Signer:
    if shutil.which("gpg") is None:
        pytest.skip("needs gpg")
    signer = Signer(tmp_path_factory.mktemp("odisee"), "ome.odisee", "Odisee",
                    "ome@odisee.invalid")  # fmt: skip
    signer.make_key()
    return signer


@pytest.fixture(autouse=True)
def gpg_of_this_machine(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(library_keys, "GPG", "gpg")


def library_of(signer: Signer, **changes: str) -> "library_keys.Library":
    return library_keys.Library(
        **{
            "name": signer.name,
            "namespace": signer.namespace,
            "fingerprint": signer.fingerprint(),
            "public_key": signer.public_key(),
        }
        | changes
    )


@needs_gpg
def test_the_pinned_key_is_trusted(odisee: Signer, tmp_path: Path) -> None:
    keyring = tmp_path / "pgp"
    library_keys.build_keyring([library_of(odisee)], keyring)
    assert (keyring / "pubring.kbx").exists() or (keyring / "pubring.gpg").exists()
    assert oct(keyring.stat().st_mode & 0o777) == "0o755"


@needs_gpg
def test_a_key_with_another_fingerprint_is_refused(odisee: Signer) -> None:
    with pytest.raises(library_keys.ConfigError, match=r"config\.json pins"):
        library_keys.check_key(library_of(odisee, fingerprint=FINGERPRINT))


@needs_gpg
def test_a_key_for_another_namespace_is_refused(odisee: Signer) -> None:
    """Without this check, Odisee's key named ome.hogent could create HoGent groups:
    controlchan only compares the user ID with verify-ome.hogent."""
    with pytest.raises(library_keys.ConfigError, match="exactly one user ID"):
        library_keys.check_key(library_of(odisee, namespace="ome.hogent"))


@needs_gpg
def test_a_key_with_a_second_user_id_is_refused(tmp_path: Path) -> None:
    signer = Signer(tmp_path, "ome.hogent", "HoGent", "ome@hogent.invalid")
    signer.make_key()
    fingerprint = signer.fingerprint()
    signer.gpg("--quick-add-uid", fingerprint, "ome.odisee")
    with pytest.raises(library_keys.ConfigError, match="exactly one user ID"):
        library_keys.check_key(library_of(signer))


@needs_gpg
def test_two_keys_in_one_public_key_are_refused(odisee: Signer, tmp_path: Path) -> None:
    other = Signer(tmp_path, "ome.hogent", "HoGent", "ome@hogent.invalid")
    other.make_key()
    both = odisee.public_key() + other.public_key()
    with pytest.raises(library_keys.ConfigError, match="one key, found 2"):
        library_keys.check_key(library_of(odisee, public_key=both))
