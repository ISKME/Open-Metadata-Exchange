"""
The tests grep the files rather than loading them, so a malformed example (a
value where a comment is expected) still fails with a clear message.
"""

import re
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
ENV_EXAMPLE = REPO_ROOT / ".env.example"

PYTHON_FILES = (
    *sorted((REPO_ROOT / "server").rglob("*.py")),
    *sorted((REPO_ROOT / "scripts").glob("*.py")),
)
# A real read of KEY, not a mention in a comment or a string. The scripts read
# their settings with os.getenv into a dict named env, hence env["KEY"].
PYTHON_READ = (
    r"""(?:getenv|environ\.get)\(\s*["']{key}["']"""
    r"""|(?:environ|\benv)\[\s*["']{key}["']\]"""
)
TEMPLATE_READ = r"""\benv\(\s*["']{key}["']\s*\)"""
COMPOSE_READ = r"\$\{{{key}\b"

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

# KEY=value or export KEY=value, also when commented out as an example: # KEY=value
KEY_LINE = re.compile(
    r"^\s*(?:#\s*)?(?:export\s+)?(?P<key>[A-Z][A-Z0-9_]*)=", re.MULTILINE
)


def documented_keys() -> list[str]:
    return KEY_LINE.findall(ENV_EXAMPLE.read_text(encoding="utf-8"))


def text_of(*paths: Path) -> str:
    return "\n".join(path.read_text(encoding="utf-8") for path in paths)


def python_without_comment_lines(*paths: Path) -> str:
    lines = text_of(*paths).splitlines()
    return "\n".join(line for line in lines if not line.lstrip().startswith("#"))


def is_read(key: str) -> bool:
    readers = (
        (PYTHON_READ, python_without_comment_lines(*PYTHON_FILES)),
        (TEMPLATE_READ, text_of(REPO_ROOT / "env.j2")),
        (COMPOSE_READ, text_of(REPO_ROOT / "docker-compose.yml")),
    )
    return any(re.search(pattern.format(key=key), text) for pattern, text in readers)


def test_env_example_exists() -> None:
    assert ENV_EXAMPLE.exists(), ".env.example is required"


@pytest.mark.parametrize("key", _ENV_EXAMPLE_REQUIRED_KEYS)
def test_env_example_documents_key(key: str) -> None:
    assert key in documented_keys(), f".env.example must set {key!r}"


def test_every_key_of_env_example_is_read() -> None:
    unread = [key for key in documented_keys() if not is_read(key)]
    assert not unread, f".env.example sets keys that no code reads: {unread}"


def test_env_example_header_warns_against_committing_real_secrets() -> None:
    text = ENV_EXAMPLE.read_text(encoding="utf-8")
    assert "DO NOT commit" in text, (
        ".env.example header should warn contributors not to commit a real .env file"
    )
