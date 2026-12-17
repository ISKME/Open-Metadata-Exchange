"""The channel of another library loads under its newsgroup name.

INN carries the group of another node, but no loaded plugin declares it.
"""

from datetime import UTC, datetime
from http import HTTPStatus

import pytest
from fastapi.testclient import TestClient

from server import utils
from server.main import app
from server.schemas import Channel, ChannelSummary, Post

FOREIGN = "ome.another-library"
client = TestClient(app)


def a_post() -> Post:
    return Post(
        id=1,
        channels=[FOREIGN],
        admin_contact="librarian@ome.test",
        subject="A card from another library",
        body="Body",
        attachments=[],
        date=datetime(2026, 12, 3, tzinfo=UTC),
    )


@pytest.fixture
def foreign_group_on_inn(monkeypatch: pytest.MonkeyPatch) -> None:
    """INN has only the group of another node, with one article."""
    assert FOREIGN not in {slug for slug, _description, _plugin in utils.get_channels()}
    _slug, _description, plugin = next(iter(utils.get_channels()))
    monkeypatch.setattr(utils, "site_plugin", plugin)  # the site of this node
    monkeypatch.setattr(
        utils, "channels_on_inn", lambda: iter([Channel(name=FOREIGN, description="")])
    )
    monkeypatch.setattr(utils, "get_all_posts", lambda _slug: [a_post()])


@pytest.mark.usefixtures("foreign_group_on_inn")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
def test_the_channel_resources_show_the_newsgroup_name() -> None:
    response = client.get("/api/imls/v2/resources/", params={"channel": FOREIGN})
    assert response.status_code == HTTPStatus.OK
    items = response.json()["resources"]["items"]
    assert [(item["site"], item["channel"]) for item in items] == [(FOREIGN, FOREIGN)]
    assert items[0]["thumbnail"] is None


# ---------- the channels come from INN ----------


def post_in(channel: str, day: int) -> Post:
    return Post(
        id=day,
        channels=[channel],
        admin_contact="librarian@ome.test",
        subject=f"A card in {channel}",
        body="Body",
        attachments=[],
        date=datetime(2026, 12, day, tzinfo=UTC),
    )


@pytest.fixture
def plugin_channels() -> list[tuple[str, str, object]]:
    """Two channels of loaded plugins: the first is on INN, the second is not."""
    channels = list(utils.get_channels())
    assert len(channels) >= 2
    return channels[:2]


@pytest.fixture
def inn_with_groups(
    monkeypatch: pytest.MonkeyPatch, plugin_channels: list[tuple[str, str, object]]
) -> None:
    """INN carries its own groups, a plugin's group and another library's group."""
    (on_inn, _description, plugin), _missing = plugin_channels
    monkeypatch.setattr(utils, "site_plugin", plugin)
    groups = ["control", "junk", "local.test", FOREIGN, on_inn]
    monkeypatch.setattr(
        utils,
        "channels_on_inn",
        lambda: iter([Channel(name=name, description="") for name in groups]),
    )

    def channel_summary(slug: str) -> ChannelSummary:
        assert slug in groups, f"{slug} is not on INN"
        return ChannelSummary(
            name=slug, estimated_total_articles=1, first_article=1, last_article=1
        )

    monkeypatch.setattr(utils, "channel_summary", channel_summary)
    # The foreign channel has the newest article
    days = {FOREIGN: 7, on_inn: 6}
    monkeypatch.setattr(
        utils,
        "get_last_n_posts",
        lambda slug, _num=3: [post_in(slug, days[slug])],
    )
    monkeypatch.setattr(
        utils, "get_all_posts", lambda slug: [post_in(slug, days[slug])]
    )


@pytest.mark.usefixtures("inn_with_groups")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
def test_the_channels_are_the_ome_groups_on_inn(
    plugin_channels: list[tuple[str, str, object]],
) -> None:
    (on_inn, description, plugin), (missing, _, _) = plugin_channels
    channels = list(utils.get_channels_on_this_node())
    # Not the groups of INN itself, and not a plugin's group that INN lacks.
    assert channels == [(FOREIGN, FOREIGN, None), (on_inn, description, plugin)]
    assert missing not in [slug for slug, _description, _plugin in channels]


@pytest.mark.usefixtures("inn_with_groups")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
def test_explore_lists_the_channel_of_another_library(
    plugin_channels: list[tuple[str, str, object]],
) -> None:
    (on_inn, description, plugin), _missing = plugin_channels
    response = client.get("/api/imls/v2/explore-oer-exchange/")
    assert response.status_code == HTTPStatus.OK
    [by_channels] = [s for s in response.json()["sections"] if s["type"] == "channels"]
    listed = {
        item["slug"]: (item["name"], item["logo"]) for item in by_channels["data"]
    }
    assert listed == {FOREIGN: (FOREIGN, None), on_inn: (description, plugin.logo)}


@pytest.mark.usefixtures("inn_with_groups")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
def test_search_filters_and_shows_the_channel_of_another_library(
    plugin_channels: list[tuple[str, str, object]],
) -> None:
    (on_inn, _description, plugin), _missing = plugin_channels
    response = client.get("/api/imls/v2/resources/")
    assert response.status_code == HTTPStatus.OK
    resources = response.json()["resources"]
    [channel_filter] = [f for f in resources["filters"] if f["keyword"] == "channel"]
    filters = {
        item["slug"]: (item["name"], item["icons"]) for item in channel_filter["items"]
    }
    assert filters[FOREIGN] == (FOREIGN, [])
    assert filters[on_inn][1] == [plugin.logo]
    assert {item["channel"] for item in resources["items"]} == {FOREIGN, on_inn}
