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


def use_channels(
    monkeypatch: pytest.MonkeyPatch, article_dates: dict[str, list[datetime]]
) -> None:
    _slug, _description, plugin = next(iter(utils.get_channels()))

    def channels_on_this_node() -> Iterator[tuple[str, str, object]]:
        for slug in article_dates:
            yield slug, slug, plugin

    def summary(slug: str) -> ChannelSummary:
        total = len(article_dates[slug])
        return ChannelSummary(
            name=slug,
            estimated_total_articles=total,
            first_article=1,
            last_article=total,
        )

    def last_posts(slug: str, num: int = 3) -> list[Post]:
        return [a_post(slug, date) for date in article_dates[slug][:num]]

    monkeypatch.setattr(utils, "get_channels_on_this_node", channels_on_this_node)
    monkeypatch.setattr(utils, "channel_summary", summary)
    monkeypatch.setattr(utils, "get_last_n_posts", last_posts)


@pytest.fixture
def three_channels(monkeypatch: pytest.MonkeyPatch) -> None:
    use_channels(monkeypatch, ARTICLE_DATES)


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


def test_explore_lists_every_channel(monkeypatch: pytest.MonkeyPatch) -> None:
    eleven = {
        f"ome.channel{month}": [datetime(2026, month, 1, tzinfo=UTC)]
        for month in range(1, 12)
    }
    use_channels(monkeypatch, eleven)
    monkeypatch.setattr(utils.site_plugin, "newsgroups", dict.fromkeys(eleven, ""))
    (channels,) = [
        section
        for section in utils.explore_summary().sections
        if section.type == "channels"
    ]
    slugs = [channel.slug for channel in channels.data]
    assert slugs == list(reversed(eleven))


@pytest.mark.usefixtures("three_channels")
def test_explore_has_one_section_with_the_channels_and_their_resource_counts() -> None:
    [section] = utils.explore_summary().sections
    assert section.type == "channels"
    counts = {channel.slug: channel.numResources for channel in section.data}
    assert counts == {"ome.new": 2, "ome.middle": 1, "ome.old": 1}


@pytest.mark.usefixtures("three_channels")
def test_each_channel_carries_the_name_of_its_library() -> None:
    _slug, _description, plugin = next(iter(utils.get_channels()))
    libraries = {channel.library for channel in utils.get_active_channels()}
    assert libraries == {plugin.site_name}


def test_each_channel_carries_the_subjects_of_its_newest_cards_most_first(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    use_channels(monkeypatch, {"ome.new": ARTICLE_DATES["ome.new"]})
    subjects = {
        datetime(2026, 12, 1, tzinfo=UTC): ["Physics", "biology"],
        datetime(2026, 11, 1, tzinfo=UTC): ["Physics", "Art"],
    }
    monkeypatch.setattr(utils, "subjects_of", lambda post: subjects[post.date])
    (channel,) = utils.get_active_channels()
    assert channel.subjects == ["Physics", "Art", "biology"]


def test_the_subjects_of_a_channel_come_from_its_newest_cards_only(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    use_channels(monkeypatch, {"ome.new": ARTICLE_DATES["ome.new"]})
    last_posts = utils.get_last_n_posts
    asked: list[int] = []

    def counting(slug: str, num: int = 3) -> list[Post]:
        asked.append(num)
        return last_posts(slug, num)

    monkeypatch.setattr(utils, "get_last_n_posts", counting)
    utils.get_active_channels()
    assert asked == [utils.CHANNEL_SUBJECT_DEPTH]
