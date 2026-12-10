"""
Tests for check_config.py: a wrong config.json gives a clear message (#377).
"""

import copy
import importlib.util
import json
from collections.abc import Callable
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
SCHEMA = REPO_ROOT / "config.schema.json"
CHECK_CONFIG = REPO_ROOT / "tools" / "docker_tools" / "j2_related" / "check_config.py"
spec = importlib.util.spec_from_file_location("check_config", CHECK_CONFIG)
check_config = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check_config)
check_config.SCHEMA = SCHEMA  # In the images the two files are in one folder

SECRET = "do-not-print-me"  # noqa: S105 - a test value
VALID = {
    "organization": "Hogeschool Gent, Bibliothèque",
    "hostname": "ome.acme.example",
    "peers": [{"name": "widget", "dns_name": "ome.widget.example"}],
    "nntp_user": {"username": "ome-api", "password": f"{SECRET} #$\"'"},
    "nntp_debug_user": {"username": "ome_debug", "password": SECRET},
}


def problems(config: object) -> list[str]:
    return check_config.problems(config, json.loads(SCHEMA.read_text()))


def test_valid_config_has_no_problems() -> None:
    assert problems(VALID) == []


@pytest.mark.parametrize(
    "extra",
    [
        {"peers": []},
        {"cms_plugin": ""},
        {"schema_version": 1},
        {"dspace": {"url": "https://dspace.example"}},  # A plugin's own block
        {"peers": [{**VALID["peers"][0], "port": 1119, "incoming_ip": "203.0.113.5"}]},
        {"peers": [{**VALID["peers"][0], "incoming_ip": "2001:db8::5"}]},
        {"peers": [{"name": "staging", "dns_name": "10.129.80.64"}]},  # As ome-infra
    ],
)
def test_optional_fields_are_accepted(extra: dict) -> None:
    assert problems({**VALID, **extra}) == []


CONFIGS = [
    REPO_ROOT / "config.json.example",
    *sorted((REPO_ROOT / "tests").glob("**/node-*.json")),
]


@pytest.mark.parametrize(
    "path", CONFIGS, ids=lambda path: str(path.relative_to(REPO_ROOT))
)
def test_every_config_in_the_repository_is_valid(path: Path) -> None:
    assert problems(json.loads(path.read_text())) == []


def set_peer(**fields: object) -> Callable[[dict], None]:
    return lambda config: config["peers"][0].update(fields)


@pytest.mark.parametrize(
    ("break_it", "expected"),
    [
        (lambda c: c.pop("organization"), "organization is missing."),
        (lambda c: c.pop("hostname"), "hostname is missing."),
        (lambda c: c.pop("peers"), "peers is missing."),
        (lambda c: c.pop("nntp_user"), "nntp_user is missing."),
        (lambda c: c.pop("nntp_debug_user"), "nntp_debug_user is missing."),
        (lambda c: c["nntp_user"].pop("password"), "nntp_user.password is missing."),
        (lambda c: c["peers"][0].pop("name"), "peers[0].name is missing."),
        (lambda c: c["peers"][0].pop("dns_name"), "peers[0].dns_name is missing."),
        (set_peer(name="WIDGET Org"), "peers[0].name is not valid."),
        (set_peer(name="x\n"), "peers[0].name is not valid."),
        (set_peer(name="ME"), "peers[0].name is not valid."),
        (
            lambda c: c["peers"].append({"name": "widget", "dns_name": "b.example"}),
            "peers[1].name is used twice.",
        ),
        (set_peer(dns_name="https://x.example"), "peers[0].dns_name is not valid."),
        (set_peer(dns_name="x.example, 10.0.0.1"), "peers[0].dns_name is not valid."),
        (set_peer(dns_name="x.example\n"), "peers[0].dns_name is not valid."),
        (set_peer(port="119"), "peers[0].port is not valid."),
        (set_peer(port=0), "peers[0].port is not valid."),
        (set_peer(port=65536), "peers[0].port is not valid."),
        (set_peer(incoming_ip=""), "peers[0].incoming_ip is not valid."),
        (set_peer(incoming_ip="x.example"), "peers[0].incoming_ip is not valid."),
        (set_peer(incomming_ip="x"), 'peers[0] has an unknown field "incomming_ip".'),
        (lambda c: c.update(peers={}), "peers is not valid."),
        (lambda c: c.update(organization='A "B"'), "organization is not valid."),
        (lambda c: c.update(organization="A\nB: c"), "organization is not valid."),
        (lambda c: c.update(hostname=""), "hostname is not valid."),
        (lambda c: c.update(schema_version=2), "schema_version is not valid."),
        (lambda c: c.update(cms_plugin=None), "cms_plugin is not valid."),
        (
            lambda c: c["nntp_user"].update(username="a b"),
            "nntp_user.username is not valid.",
        ),
        (
            lambda c: c["nntp_user"].update(password=""),
            "nntp_user.password is not valid.",
        ),
        (
            lambda c: c["nntp_user"].update(password=f"{SECRET}\n"),
            "nntp_user.password is not valid.",
        ),
    ],
)
def test_each_wrong_field_has_its_own_message(
    break_it: Callable[[dict], None], expected: str
) -> None:
    config = copy.deepcopy(VALID)
    break_it(config)
    found = problems(config)
    assert len(found) == 1, found
    assert found[0].startswith(expected)
    # The message also says what belongs there, and never repeats a value.
    assert len(found[0]) > len(expected) + 10
    assert SECRET not in found[0]


@pytest.mark.parametrize(
    ("path", "name"),
    [
        (["organization"], "organization"),
        (["hostname"], "hostname"),
        (["peers"], "peers"),
        (["peers", 0], "peers[0]"),
        (["peers", 0, "name"], "peers[0].name"),
        (["peers", 0, "incoming_ip"], "peers[0].incoming_ip"),
        (["nntp_user"], "nntp_user"),
        (["nntp_user", "username"], "nntp_user.username"),
        (["nntp_user", "password"], "nntp_user.password"),
        (["innfeed"], "innfeed"),
    ],
    ids=lambda value: value if isinstance(value, str) else "",
)
def test_a_number_is_refused_where_it_does_not_belong(
    path: list[str | int], name: str
) -> None:
    config = copy.deepcopy(VALID)
    node = config
    for part in path[:-1]:
        node = node[part]
    node[path[-1]] = 5
    found = problems(config)
    assert len(found) == 1, found
    assert found[0].startswith(f"{name} is not valid. ")


def test_the_file_must_be_an_object() -> None:
    (problem,) = problems([])
    assert problem.startswith("the file is not valid. It must start with {")


def test_every_problem_is_reported_at_once() -> None:
    config = copy.deepcopy(VALID)
    del config["hostname"]
    config["peers"] = [{"name": "a b"}]
    assert [line.split(" is ")[0] for line in problems(config)] == [
        "hostname",
        "peers[0].dns_name",
        "peers[0].name",
    ]


def run(tmp_path: Path, text: str) -> int:
    path = tmp_path / "config.json"
    path.write_text(text)
    return check_config.main([str(path)])


def test_main_accepts_a_valid_file(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run(tmp_path, json.dumps(VALID)) == 0
    assert capsys.readouterr() == ("", "")


def test_main_shows_the_problem_without_passwords(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    config = {**VALID, "nntp_user": {"username": "a b", "password": f"{SECRET}\n"}}
    assert run(tmp_path, json.dumps(config)) == 1
    error = capsys.readouterr().err
    assert "nntp_user.username is not valid." in error
    assert "nntp_user.password is not valid." in error
    assert SECRET not in error


def test_main_points_at_broken_json(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    text = f'{{\n  "organization": "{SECRET}"\n  "peers": []\n}}'  # A missing comma
    assert run(tmp_path, text) == 1
    error = capsys.readouterr().err
    assert "line 3, column 3" in error
    assert SECRET not in error
