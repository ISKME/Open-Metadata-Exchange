"""Tests for server/plugins/oercommons/load_oercommons_records_to_nntp.py.

Unit-level coverage (no NNTP server needed) for the translate-and-build-article step
that completes the OERCommons import workflow: every cached raw hit should become a
proper NNTP article (per server.nntp_article.make_plugin_article), and a malformed hit
should be skipped rather than aborting the batch.

The last test actually posts to and reads from NEWSGROUP, so -- like every other
INN-backed test in this project (see tests/test_ome_node.py, CONTRIBUTING.md's "What a
test needs") -- it needs INN reachable at NNTP_SERVER (default 127.0.0.1), port 119,
and is not individually skipped without it: a plain `uv run pytest` with INN running
(e.g. via this project's Docker Compose stack) runs it for real.
"""

import json
from pathlib import Path

import pytest

from server.plugins.oercommons.load_oercommons_records_to_nntp import (
    NEWSGROUP,
    build_article,
    load_oercommons_records_to_nntp,
    load_raw_hits,
)

OERCOMMONS_DIR = Path(__file__).parent.parent / "server" / "plugins" / "oercommons"


def _real_hit() -> dict:
    return json.loads((OERCOMMONS_DIR / "oercommons.json").read_text(encoding="utf-8"))


def test_build_article_from_real_hit(tmp_path: Path) -> None:
    """A real cached hit becomes an NNTP article with the title and two enclosures."""
    hit = _real_hit()
    article = build_article(hit, tmp_path)
    assert article is not None
    assert article["Subject"] == "Basic Analysis: Introduction to Real Analysis"
    attachments = list(article.iter_attachments())
    assert len(attachments) == 2
    assert attachments[0].get_content_type() == "application/json"
    assert attachments[1].get_content_type() == "application/json"


def test_build_article_skips_malformed_hit(tmp_path: Path) -> None:
    """A hit that fails validation is skipped (returns None), not raised."""
    bad_hit = {"not_a_real_field": 42}
    assert build_article(bad_hit, tmp_path) is None


def test_load_raw_hits_missing_cache_raises(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        load_raw_hits(tmp_path / "does_not_exist.json")


def test_load_raw_hits_reads_cached_list(tmp_path: Path) -> None:
    hit = _real_hit()
    cache_path = tmp_path / "cache.json"
    cache_path.write_text(json.dumps([hit, hit]))
    assert load_raw_hits(cache_path) == [hit, hit]


@pytest.mark.thread_unsafe(reason="Posts to and reads back a shared newsgroup")
def test_load_oercommons_records_to_nntp_posts_and_is_readable(tmp_path: Path) -> None:
    """End-to-end: a cached batch is translated, posted, and readable from NEWSGROUP.

    Like the other single-plugin-newsgroup cases documented in INSTALL.md's "Create a
    channel", NEWSGROUP is not one of INN's defaults and is not preseeded by CI's
    generic INN service image: it must be created first (``ome-newgroup
    ome.oercommons "..."`` on this project's own Docker Compose stack). Skips cleanly
    when it isn't there yet, rather than failing, so this test doesn't need a bespoke
    CI job the way tests/peering/ has one.
    """
    from nntp import NNTPClient, NNTPReplyError  # noqa: PLC0415

    from server.plugins.oercommons.load_oercommons_records_to_nntp import (  # noqa: PLC0415
        NNTP_PASSWD,
        NNTP_SERVER,
        NNTP_USER,
    )

    hit = _real_hit()
    cache_path = tmp_path / "oercommons_python_materials.json"
    cache_path.write_text(json.dumps([hit]))

    try:
        posted = load_oercommons_records_to_nntp(
            cache_path=cache_path, scratch_dir=tmp_path
        )
    except NNTPReplyError as exc:
        pytest.skip(f"{NEWSGROUP} is not set up on this NNTP server yet: {exc}")
    except ConnectionRefusedError:
        pytest.skip(f"No NNTP server reachable at {NNTP_SERVER}:119")
    assert posted == 1

    with NNTPClient(
        NNTP_SERVER, port=119, username=NNTP_USER, password=NNTP_PASSWD
    ) as nntp_client:
        if NNTP_USER:
            nntp_client.login()
        nntp_client.group(NEWSGROUP)
        _article_number, headers, _body = nntp_client.article()
        assert headers.get("Subject") == "Basic Analysis: Introduction to Real Analysis"
