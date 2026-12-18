"""Explore and Browse show the newest cards and the most recently active channels."""

from collections.abc import Iterator
from datetime import UTC, datetime

import pytest

from server import utils
from server.schemas import ChannelSummary, Post

# Channel slug -> the dates of its articles, as INN would return them.
ARTICLE_DATES = {
    "ome.old": [datetime(2026, 1, 1, tzinfo=UTC)],
    "ome.middle": [datetime(2026, 6, 1, tzinfo=UTC)],
    "ome.new": [datetime(2026, 12, 1, tzinfo=UTC), datetime(2026, 11, 1, tzinfo=UTC)],
}


def a_post(channel: str, date: datetime) -> Post:
    return Post(
        id=1,
        channels=[channel],
        admin_contact="librarian@ome.test",
        subject=f"A card from {date:%Y-%m-%d}",
        body="Body",
        attachments=[],
        date=date,
    )


@pytest.fixture
def three_channels(monkeypatch: pytest.MonkeyPatch) -> None:
    _slug, _description, plugin = next(iter(utils.get_channels()))

    def channels_on_this_node() -> Iterator[tuple[str, str, object]]:
        for slug in ARTICLE_DATES:
            yield slug, slug, plugin

    def summary(slug: str) -> ChannelSummary:
        return ChannelSummary(
            name=slug, estimated_total_articles=1, first_article=1, last_article=1
        )

    def last_posts(slug: str, num: int = 3) -> list[Post]:
        return [a_post(slug, date) for date in ARTICLE_DATES[slug][:num]]

    monkeypatch.setattr(utils, "get_channels_on_this_node", channels_on_this_node)
    monkeypatch.setattr(utils, "channel_summary", summary)
    monkeypatch.setattr(utils, "get_last_n_posts", last_posts)


@pytest.mark.usefixtures("three_channels")
def test_latest_articles_keeps_the_newest_of_all_channels() -> None:
    dates = [post.date for post in utils.get_latest_articles(3)]
    assert dates == [*ARTICLE_DATES["ome.new"], ARTICLE_DATES["ome.middle"][0]]


@pytest.mark.usefixtures("three_channels")
def test_active_channels_keeps_the_most_recently_active() -> None:
    slugs = [channel.slug for channel in utils.get_active_channels(2)]
    assert slugs == ["ome.new", "ome.middle"]


@pytest.mark.usefixtures("three_channels")
def test_active_channels_without_a_limit_returns_every_channel() -> None:
    slugs = [channel.slug for channel in utils.get_active_channels()]
    assert slugs == ["ome.new", "ome.middle", "ome.old"]
