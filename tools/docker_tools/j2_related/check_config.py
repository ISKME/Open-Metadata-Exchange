"""
Check config.json against config.schema.json, at container start.

    python3 check_config.py <config.json>

Without this check a wrong value ends in an INN config that innd or innfeed refuses,
sometimes while the container keeps running. Prints every problem with the field, what
is wrong and what belongs there, and exits with 1. It never prints a value from
config.json, because some of them are passwords.
"""

# ruff: noqa: INP001 - a script copied into the images, not part of a package

import json
import sys
from pathlib import Path

import jsonschema

SCHEMA = Path(__file__).with_name("config.schema.json")


def field(path: list[str | int]) -> str:
    """The place of a field as a person writes it: peers[0].dns_name."""
    text = ""
    for part in path:
        if isinstance(part, int):
            text += f"[{part}]"
        else:
            text += f".{part}" if text else part
    return text or "the file"


def describe(schema: dict, path: list[str | int]) -> str:
    """The description in the schema of the field at this path."""
    node = schema
    for part in path:
        if "$ref" in node:
            node = schema["$defs"][node["$ref"].rsplit("/", 1)[1]]
        node = node["items"] if isinstance(part, int) else node["properties"][part]
    return node.get("description", "")


def double_names(config: object) -> list[str]:
    """Names used twice: innfeed then sends nothing. A schema cannot compare them."""
    peers = config.get("peers") if isinstance(config, dict) else None
    seen, found = set(), []
    for number, peer in enumerate(peers if isinstance(peers, list) else []):
        name = peer.get("name") if isinstance(peer, dict) else None
        if isinstance(name, str) and name in seen:
            place = field(["peers", number, "name"])
            found.append(f"{place} is used twice. Give every peer its own name.")
        elif isinstance(name, str):
            seen.add(name)
    return found


def problems(config: object, schema: dict) -> list[str]:
    """Every problem in config, each as one line. Empty when it is valid."""
    validator = jsonschema.Draft202012Validator(
        schema, format_checker=jsonschema.FormatChecker()
    )
    found = []
    for error in validator.iter_errors(config):
        path = list(error.absolute_path)
        if error.validator == "required":
            for key in error.validator_value:
                if key not in error.instance:
                    place = [*path, key]
                    found.append(
                        f"{field(place)} is missing. {describe(schema, place)}"
                    )
        elif error.validator == "additionalProperties":
            known = error.schema["properties"]
            found.extend(
                f"{field(path)} has an unknown field {json.dumps(key)}. "
                f"Known fields: {', '.join(known)}."
                for key in error.instance
                if key not in known
            )
        else:
            found.append(f"{field(path)} is not valid. {describe(schema, path)}")
    return sorted({*found, *double_names(config)})


def main(argv: list[str]) -> int:
    path = Path(argv[0])
    try:
        config = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        print(
            f"config.json is not valid JSON: line {error.lineno}, "
            f"column {error.colno}: {error.msg}. "
            "Often a comma or a quote is missing just before it.",
            file=sys.stderr,
        )
        return 1
    except (OSError, UnicodeDecodeError) as error:
        print(f"config.json cannot be read: {type(error).__name__}", file=sys.stderr)
        return 1
    found = problems(config, json.loads(SCHEMA.read_text(encoding="utf-8")))
    if found:
        print(
            "config.json has a problem, so this node does not start:", file=sys.stderr
        )
        for problem in found:
            print(f"- {problem}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
