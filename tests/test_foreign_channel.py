"""The channel of another library loads under its newsgroup name.

INN carries the group of another node, but no loaded plugin declares it (#413).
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
    monkeypatch.setattr(
        utils,
        "channel_summary",
        lambda slug: ChannelSummary(
            name=slug, estimated_total_articles=1, first_article=1, last_article=1
        ),
    )
    monkeypatch.setattr(utils, "get_last_n_posts", lambda _slug, _num=3: [a_post()])
    monkeypatch.setattr(utils, "get_latest_articles", lambda _num: [a_post()])


@pytest.mark.usefixtures("foreign_group_on_inn")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
@pytest.mark.parametrize(
    "url", [f"/api/channel/{FOREIGN}", f"/api/imls/v2/collections/{FOREIGN}/0"]
)
def test_the_channel_summary_shows_the_newsgroup_name(url: str) -> None:
    response = client.get(url)
    assert response.status_code == HTTPStatus.OK
    collection = response.json()["collection"]
    assert collection["micrositeName"] == FOREIGN
    assert collection["channel"] == FOREIGN
    assert collection["thumbnail"] == ""


@pytest.mark.usefixtures("foreign_group_on_inn")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
def test_a_channel_of_a_plugin_keeps_its_name_and_logo() -> None:
    slug, _description, plugin = next(iter(utils.get_channels()))
    assert plugin.logo  # else an empty logo would not tell the two cases apart
    response = client.get(f"/api/channel/{slug}")
    assert response.status_code == HTTPStatus.OK
    collection = response.json()["collection"]
    assert collection["micrositeName"] == plugin.site_name
    assert collection["thumbnail"] == plugin.logo


@pytest.mark.usefixtures("foreign_group_on_inn")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
@pytest.mark.parametrize(
    "url",
    [
        f"/api/imls/v2/collections/{FOREIGN}/0/resources",
        f"/api/imls/v2/resources/?tenant={FOREIGN}",
    ],
)
def test_the_channel_resources_show_the_newsgroup_name(url: str) -> None:
    response = client.get(url)
    assert response.status_code == HTTPStatus.OK
    items = response.json()["resources"]["items"]
    assert [(item["site"], item["channel"]) for item in items] == [(FOREIGN, FOREIGN)]
    assert items[0]["thumbnail"] == ""


@pytest.mark.usefixtures("foreign_group_on_inn")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
def test_browse_shows_an_article_of_another_library() -> None:
    response = client.get("/api/imls/v2/collections/browse/")
    assert response.status_code == HTTPStatus.OK
    items = response.json()["collections"]["items"]
    assert [(item["micrositeName"], item["thumbnail"]) for item in items] == [
        (FOREIGN, "")
    ]


# ---------- the channels come from INN (#310) ----------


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


@pytest.mark.usefixtures("inn_with_groups")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
def test_the_channels_are_the_ome_groups_on_inn(
    plugin_channels: list[tuple[str, str, object]],
) -> None:
    (on_inn, description, plugin), (missing, _, _) = plugin_channels
    channels = list(utils.get_channels_on_this_node())
    # Not the groups of INN itself, and not a plugin's group that INN lacks.
    # get_ome_plugins() loads the plugin files again on every call: compare names.
    assert [(slug, d, p and p.__name__) for slug, d, p in channels] == [
        (FOREIGN, FOREIGN, None),
        (on_inn, description, plugin.__name__),
    ]
    assert missing not in [slug for slug, _description, _plugin in channels]


@pytest.mark.usefixtures("inn_with_groups")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
def test_explore_lists_the_channel_of_another_library(
    plugin_channels: list[tuple[str, str, object]],
) -> None:
    (on_inn, description, plugin), _missing = plugin_channels
    response = client.get("/api/imls/v2/explore-oer-exchange/")
    assert response.status_code == HTTPStatus.OK
    [by_channels] = [
        s for s in response.json()["sections"] if s["type"] == "Microsites"
    ]
    listed = {
        item["slug"]: (item["name"], item["logo"]) for item in by_channels["data"]
    }
    assert listed == {FOREIGN: (FOREIGN, None), on_inn: (description, plugin.logo)}


@pytest.mark.usefixtures("inn_with_groups")
@pytest.mark.thread_unsafe(reason="replaces the INN calls in utils for every thread")
def test_browse_filters_and_shows_the_channel_of_another_library(
    plugin_channels: list[tuple[str, str, object]],
) -> None:
    (on_inn, _description, plugin), _missing = plugin_channels
    response = client.get("/api/imls/v2/collections/browse/")
    assert response.status_code == HTTPStatus.OK
    collections = response.json()["collections"]
    [channel_filter] = collections["filters"]
    filters = {
        item["slug"]: (item["name"], item["icons"]) for item in channel_filter["items"]
    }
    assert filters[FOREIGN] == (FOREIGN, [])
    assert filters[on_inn][1] == [plugin.logo]
    assert {item["channel"] for item in collections["items"]} == {FOREIGN, on_inn}
