#!/usr/bin/env -S uv run --script
#
# /// script
# requires-python = ">=3.13"
# dependencies = [
#     "httpx2",
#     "pydantic",
#     "pynntp",
# ]
# ///

"""
Complete the OER Commons import workflow: load cached OER Commons materials into the
default NNTP server.

Unlike ``eric/load_eric_open_records_to_nntp.py`` (which posts raw, untranslated ERIC
records), this script completes the translation step for every record: each cached raw
OER Commons search hit is translated through :class:`OERCommonsPlugin` into an OME
``EducationResource`` card, built into a full NNTP article via
:func:`server.nntp_article.make_plugin_article` (so every posted article carries both
the raw source JSON and the translated OME JSON as MIME enclosures, per
``.github/skills/plugin.md`` step 7), and posted to the ``ome.oercommons`` newsgroup.

A record that fails translation or validation is skipped and logged; the rest of the
batch still runs (see ``bulk_translate()`` in ``bulk_import.py`` for the same policy).

``oercommons_python_materials.json`` (written by ``bulk_import.py``) must exist in the
same directory as this script, or be passed explicitly via ``--cache``.
"""

import argparse
import json
import logging
import os
from email.message import EmailMessage
from pathlib import Path

from nntp import NNTPClient, NNTPReplyError

from server.nntp_article import make_plugin_article
from server.plugins.oercommons.plugin import OERCommonsPlugin

logger = logging.getLogger(__name__)

NEWSGROUP = "ome.oercommons"
HERE = Path(__file__).resolve().parent
DEFAULT_CACHE_PATH = HERE / "oercommons_python_materials.json"
# Same NNTP_SERVER/NNTP_USER/NNTP_PASSWD convention as server/connection_pool.py, so
# this script authenticates the same way this node's own routes do: INN's readers.conf
# grants posting rights to "*,!junk,!control,!control.*" (which includes ome.oercommons)
# to whichever user logs in with these credentials, from any host, not only localhost.
NNTP_SERVER = os.getenv("NNTP_SERVER", "127.0.0.1")
NNTP_USER = os.getenv("NNTP_USER", "")
NNTP_PASSWD = os.getenv("NNTP_PASSWD", "")

plugin = OERCommonsPlugin()


def load_raw_hits(cache_path: Path) -> list[dict]:
    """The raw OER Commons search hits cached by ``bulk_import.py``."""
    if not cache_path.exists():
        msg = (
            f"{cache_path} does not exist. Run "
            "server/plugins/oercommons/bulk_import.py first."
        )
        raise FileNotFoundError(msg)
    return json.loads(cache_path.read_text())


def build_article(hit: dict, scratch_dir: Path) -> EmailMessage | None:
    """Translate one raw OER Commons hit into an NNTP article.

    Writes the raw hit to ``<scratch_dir>/<id>_item.json`` so
    :func:`make_plugin_article` can read it and write its ``_ome_item.json``
    side-effect next to it, matching every other plugin's fixture-file convention.
    Returns ``None`` (and logs a warning) for a hit that fails translation, instead
    of raising and aborting the batch.
    """
    item_id = str(hit.get("_id", "item")).replace("/", "_")
    item_path = scratch_dir / f"{item_id}_item.json"
    item_path.write_text(json.dumps(hit, indent=2) + "\n")
    try:
        return make_plugin_article(plugin, item_path)
    except (ValueError, AttributeError, TypeError) as exc:
        logger.warning("Skipping malformed OER Commons hit %s: %s", item_id, exc)
        return None


def post_article(nntp_client: NNTPClient, article: EmailMessage) -> str | bool:
    """Post one NNTP article (an :class:`email.message.EmailMessage`) to NEWSGROUP.

    Matches the header/body split `server/ome_node.py`'s `create_post()` already uses
    for every other article this node posts: pynntp's `post()` takes protocol headers
    and the body separately, so the serialized MIME message is split at its first
    blank line. `make_plugin_article()` does not set a "From" header (it is also used
    to build fixture `.eml` files, not only to post), but INN rejects a post without
    one, so it is added here -- using `plugin.librarian_contact`, the same field
    `server/main.py` already uses as `admin_contact` for articles posted through the
    API, rather than a hardcoded address.
    """
    headers = dict(article.items())
    headers["Newsgroups"] = NEWSGROUP
    headers.setdefault("From", plugin.librarian_contact)
    body = article.as_string().split("\n\n", 1)[1]
    return nntp_client.post(headers=headers, body=body)


def load_oercommons_records_to_nntp(
    cache_path: Path = DEFAULT_CACHE_PATH,
    scratch_dir: Path | None = None,
) -> int:
    """Translate and post every cached OER Commons record; return the count posted."""
    scratch_dir = scratch_dir or cache_path.parent
    hits = load_raw_hits(cache_path)
    posted = 0

    try:
        with NNTPClient(
            NNTP_SERVER, port=119, username=NNTP_USER, password=NNTP_PASSWD
        ) as nntp_client:
            if NNTP_USER:
                nntp_client.login()
            nntp_client.group(NEWSGROUP)
            for hit in hits:
                article = build_article(hit, scratch_dir)
                if article is None:
                    continue
                try:
                    post_article(nntp_client, article)
                except NNTPReplyError as exc:
                    logger.warning("Error posting %s: %s", hit.get("_id"), exc)
                    continue
                posted += 1
                print(f"Posted record: {hit.get('_id')}")
    except ConnectionRefusedError as exc:
        msg = "Is the Docker-based NNTP server running?"
        raise ConnectionRefusedError(msg) from exc

    return posted


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--cache",
        type=Path,
        default=DEFAULT_CACHE_PATH,
        help="Path to the cached OER Commons search hits (from bulk_import.py).",
    )
    args = parser.parse_args()

    count = load_oercommons_records_to_nntp(cache_path=args.cache)
    print(f"{count} record(s) posted successfully to {NEWSGROUP}.")
