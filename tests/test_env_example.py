"""`.env.example` lists the variables that the code reads, and only those.

The tests grep the files rather than importing them, so a malformed example
(e.g. a value where a comment is expected) still surfaces a clear failure.
"""

import re
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
ENV_EXAMPLE = REPO_ROOT / ".env.example"

# Where a variable of `.env` is read: the Python code (os.getenv), the template
# of the FastAPI .env (env("...")) and the interpolation of Docker Compose.
READERS = (
    *sorted((REPO_ROOT / "server").rglob("*.py")),
    *sorted((REPO_ROOT / "scripts").glob("*.py")),
    REPO_ROOT / "env.j2",
    REPO_ROOT / "docker-compose.yml",
)

_ENV_EXAMPLE_REQUIRED_KEYS = (
    "NNTP_SERVER",
    "NNTP_USER",
    "NNTP_PASSWD",
    "INN_SERVER_NAME",
    "CMS_PLUGIN",
    "OME_DATABASE_URL",
    "DSPACE_HOST",
    "DSPACE_DEPOSIT_EMAIL",
    "DSPACE_DEPOSIT_PASSWORD",
)

# KEY=value, also when commented out as an example: # KEY=value
KEY_LINE = re.compile(r"^#?\s?(?P<key>[A-Z][A-Z0-9_]*)=", re.MULTILINE)


def documented_keys() -> list[str]:
    return KEY_LINE.findall(ENV_EXAMPLE.read_text(encoding="utf-8"))


def code_that_reads_env() -> str:
    return "\n".join(path.read_text(encoding="utf-8") for path in READERS)


def test_env_example_exists() -> None:
    assert ENV_EXAMPLE.exists(), ".env.example is required"


@pytest.mark.parametrize("key", _ENV_EXAMPLE_REQUIRED_KEYS)
def test_env_example_documents_key(key: str) -> None:
    assert key in documented_keys(), f".env.example must set {key!r}"


def test_every_key_of_env_example_is_read() -> None:
    code = code_that_reads_env()
    unread = [key for key in documented_keys() if not re.search(rf"\b{key}\b", code)]
    assert not unread, f".env.example sets keys that no code reads: {unread}"


def test_env_example_header_warns_against_committing_real_secrets() -> None:
    text = ENV_EXAMPLE.read_text(encoding="utf-8")
    assert "DO NOT commit" in text, (
        ".env.example header should warn contributors not to commit a real .env file"
    )
