"""
Render the config templates of a container from its config.json, at container start.

    python3 render_config.py <config.json> <template.j2>...

Writes each <name>.j2 next to it as <name>. With --stdout, prints the result instead
(for one template, used by the tests). Behaves like j2cli, which this replaces: a key
missing from config.json is an error (StrictUndefined), the last newline is kept, and
env("NAME") reads an environment variable.
"""

# ruff: noqa: INP001 - a script copied into the images, not part of a package

import argparse
import json
import os
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path

import jinja2


def passwd_hash(password: str) -> str:
    """SHA-256 crypt hash of the password, as INN's newsusers file expects.

    openssl gets the password on stdin, without a shell, so no character in it can
    change the command, and it does not show up in the process list.
    """
    if "\n" in password or "\r" in password:
        msg = "a password cannot contain a line break"
        raise ValueError(msg)
    result = subprocess.run(
        ["openssl", "passwd", "-5", "-stdin"],  # noqa: S607 - openssl from the image
        input=password,
        capture_output=True,
        text=True,
        check=True,
    )
    return result.stdout.strip()


def dotenv(value: object) -> str:
    """The value in double quotes for .env, read back unchanged by uv run --env-file.

    Unquoted, a space or quote breaks the line, # starts a comment and $NAME expands.
    Inside double quotes only \\, " and $ are special, so those are escaped.
    """
    text = str(value)
    if "\n" in text or "\r" in text:
        msg = "a value in .env cannot contain a line break"
        raise ValueError(msg)
    escaped = text.replace("\\", "\\\\").replace('"', '\\"').replace("$", "\\$")
    return f'"{escaped}"'


def env(name: str, default: str | None = None) -> str:
    """The environment variable, like j2cli's env(): an error when it is missing."""
    value = os.environ.get(name, default)
    if value is None:
        msg = f"environment variable {name} is not set"
        raise ValueError(msg)
    return value


def render(
    template: Path,
    config: dict,
    hash_password: Callable[[str], str] = passwd_hash,
) -> str:
    """The template filled in with config."""
    environment = jinja2.Environment(  # noqa: S701 - config files, not HTML
        loader=jinja2.FileSystemLoader(template.parent),
        keep_trailing_newline=True,
        undefined=jinja2.StrictUndefined,
    )
    environment.filters["passwd_hash"] = hash_password
    environment.filters["dotenv"] = dotenv
    environment.globals["env"] = env
    return environment.get_template(template.name).render(config)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0].strip())
    parser.add_argument("config", type=Path, help="config.json")
    parser.add_argument("templates", type=Path, nargs="+", help="<name>.j2 files")
    parser.add_argument("--stdout", action="store_true", help="print, do not write")
    args = parser.parse_args(argv)

    try:
        config = json.loads(args.config.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        print(f"{args.config}: {error}", file=sys.stderr)
        return 1
    for template in args.templates:
        try:
            text = render(template, config)
        except (
            jinja2.TemplateError,
            ValueError,
            subprocess.CalledProcessError,
        ) as error:
            print(f"{template}: {error}", file=sys.stderr)
            return 1
        if args.stdout:
            sys.stdout.write(text)
        else:
            # Writing into an existing file keeps its owner and mode (Debian's 640).
            template.with_suffix("").write_text(text, encoding="utf-8")
            print(f"rendered {template.with_suffix('')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
