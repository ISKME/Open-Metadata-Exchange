"""
Tests for tools/docker_tools/j2_related/render_config.py, which renders the config
templates of the NNTP and API containers at start (it replaced j2cli).
"""

import importlib.util
import json
import subprocess
from pathlib import Path

import pytest

RENDER_CONFIG = (
    Path(__file__).resolve().parent.parent
    / "tools"
    / "docker_tools"
    / "j2_related"
    / "render_config.py"
)
spec = importlib.util.spec_from_file_location("render_config", RENDER_CONFIG)
render_config = importlib.util.module_from_spec(spec)
spec.loader.exec_module(render_config)


def matches(password: str, hashed: str) -> bool:
    """Whether hashed is openssl's SHA-256 crypt hash of password ($5$<salt>$<hash>)."""
    salt = hashed.split("$")[2]
    again = subprocess.run(  # noqa: S603 - test passwords, no shell
        ["openssl", "passwd", "-5", "-salt", salt, "-stdin"],  # noqa: S607
        input=password,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    return again == hashed


@pytest.mark.parametrize(
    "password",
    ["Secret123", "my pass", "pa$HOME", "it's", 'say "hi"', "x; echo RAN", "`id`"],
)
def test_passwd_hash_of_any_password(password: str) -> None:
    """One hash of exactly this password: a shell would split, expand or run it."""
    hashed = render_config.passwd_hash(password)
    assert hashed.startswith("$5$")
    assert "\n" not in hashed
    assert matches(password, hashed)


def test_passwd_hash_refuses_a_line_break() -> None:
    """openssl -stdin reads one line, so it would hash only the first part."""
    with pytest.raises(ValueError, match="line break"):
        render_config.passwd_hash("first\nsecond")


def write(path: Path, text: str) -> Path:
    path.write_text(text)
    return path


def test_renders_next_to_the_template(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("OME_TEST_SERVER", "nntp-server")
    config = write(tmp_path / "config.json", json.dumps({"user": {"name": "api"}}))
    template = write(
        tmp_path / "app.conf.j2",
        'user={{ user.name }}\nserver={{ env("OME_TEST_SERVER") }}\n',
    )

    assert render_config.main([str(config), str(template)]) == 0
    assert (tmp_path / "app.conf").read_text() == "user=api\nserver=nntp-server\n"


def test_keeps_the_mode_of_an_existing_file(tmp_path: Path) -> None:
    """Debian's INN files that can hold passwords are 640; rendering keeps that."""
    config = write(tmp_path / "config.json", "{}")
    template = write(tmp_path / "secret.conf.j2", "text\n")
    rendered = write(tmp_path / "secret.conf", "")
    rendered.chmod(0o640)

    assert render_config.main([str(config), str(template)]) == 0
    assert rendered.stat().st_mode & 0o777 == 0o640


def test_missing_key_stops_with_its_name(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    """A key missing from config.json is an error, never an empty value.

    Plain Jinja2 only fails on a missing nested key (nntp_user.username); a missing
    top-level key (cms_plugin in env.j2) would silently become empty.
    """
    config = write(tmp_path / "config.json", "{}")
    template = write(tmp_path / ".env.j2", "CMS_PLUGIN={{ cms_plugin }}\n")

    assert render_config.main([str(config), str(template)]) == 1
    assert "cms_plugin" in capsys.readouterr().err
    assert not (tmp_path / ".env").exists()


def test_missing_environment_variable_stops(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("OME_TEST_MISSING", raising=False)
    config = write(tmp_path / "config.json", "{}")
    template = write(tmp_path / ".env.j2", '{{ env("OME_TEST_MISSING") }}\n')

    assert render_config.main([str(config), str(template)]) == 1
    assert "OME_TEST_MISSING is not set" in capsys.readouterr().err


def test_stdout_prints_instead_of_writing(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    config = write(tmp_path / "config.json", '{"name": "a"}')
    template = write(tmp_path / "x.j2", "{{ name }}\n")

    assert render_config.main([str(config), str(template), "--stdout"]) == 0
    assert capsys.readouterr().out == "a\n"
    assert not (tmp_path / "x").exists()


ENV_TEMPLATE = Path(__file__).resolve().parent.parent / "env.j2"


@pytest.mark.parametrize(
    "password",
    [
        "Secret123",
        "a #b",
        "pa$HOME",
        "my pass",
        "it's",
        'a"b',
        "back\\slash",
        "x; echo RAN",
        "`id`",
    ],
)
def test_env_password_reaches_the_api_unchanged(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, password: str
) -> None:
    """The API reads .env with uv run --env-file: it must get the exact password."""
    monkeypatch.setenv("INN_SERVER_NAME", "nntp-server")
    config = {"cms_plugin": "x", "nntp_user": {"username": "api", "password": password}}
    env_file = tmp_path / ".env"
    env_file.write_text(render_config.render(ENV_TEMPLATE, config), encoding="utf-8")
    read_back = subprocess.run(  # noqa: S603 - test values, no shell
        [  # noqa: S607 - uv runs these tests
            "uv",
            "run",
            "--no-project",
            f"--env-file={env_file}",
            "python",
            "-c",
            "import json, os; print(json.dumps(os.environ.get('NNTP_PASSWD')))",
        ],
        capture_output=True,
        text=True,
        check=True,
    ).stdout
    assert json.loads(read_back) == password


def test_dotenv_refuses_a_line_break() -> None:
    with pytest.raises(ValueError, match="line break"):
        render_config.dotenv("two\nlines")
