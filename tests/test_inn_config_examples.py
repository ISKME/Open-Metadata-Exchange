"""
Check that every INN config template has an up-to-date example next to it.

The NNTP container renders each server_config/news_server/etc/news/<name>.j2 into <name>
at start, from its config.json. <name>.example shows the result for config.json.example,
so a reader sees what the file looks like. This test renders the templates the same way
(j2cli: StrictUndefined, keep_trailing_newline) and fails when an example is missing or
out of date. After a change to a template, write the examples again with:

    uv run python tests/test_inn_config_examples.py
"""

import json
from pathlib import Path

import jinja2
import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
TEMPLATES = REPO_ROOT / "server_config" / "news_server" / "etc" / "news"
CONFIG_EXAMPLE = REPO_ROOT / "config.json.example"
# passwd_hash (tools/docker_tools/j2_related/j2_filters.py) uses a random salt, so a
# real hash would change at every render. The example shows where the hash goes instead.
HASH_PLACEHOLDER = "<password hash, made at container start>"
REWRITE = "run: uv run python tests/test_inn_config_examples.py"


def render(template: Path) -> str:
    """The template filled in with config.json.example."""
    env = jinja2.Environment(  # noqa: S701 - config files, not HTML
        loader=jinja2.FileSystemLoader(template.parent),
        keep_trailing_newline=True,
        undefined=jinja2.StrictUndefined,
    )
    env.filters["passwd_hash"] = lambda _password: HASH_PLACEHOLDER
    config = json.loads(CONFIG_EXAMPLE.read_text())
    return env.get_template(template.name).render(config)


def example_of(template: Path) -> Path:
    return template.with_suffix(".example")


TEMPLATE_FILES = sorted(TEMPLATES.glob("*.j2"))


def test_there_are_templates() -> None:
    assert TEMPLATE_FILES, f"no templates found in {TEMPLATES}"


@pytest.mark.parametrize("template", TEMPLATE_FILES, ids=lambda path: path.name)
def test_example_matches_template(template: Path) -> None:
    example = example_of(template)
    assert example.exists(), f"{example.name} is missing; {REWRITE}"
    assert example.read_text() == render(template), (
        f"{example.name} is out of date with {template.name}; {REWRITE}"
    )


def test_no_example_without_template() -> None:
    orphans = [
        path.name
        for path in TEMPLATES.glob("*.example")
        if not path.with_suffix(".j2").exists()
    ]
    assert not orphans, f"examples without a template: {orphans}"


if __name__ == "__main__":
    for template in TEMPLATE_FILES:
        example_of(template).write_text(render(template))
        print(f"wrote {example_of(template).relative_to(REPO_ROOT)}")
