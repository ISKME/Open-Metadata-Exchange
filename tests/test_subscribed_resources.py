"""
INN is a fake that knows a few channels. The route tests need a PostgreSQL, see
``OME_DATABASE_URL`` and ``test_card_mapping.py``.
"""

from datetime import UTC, datetime
from http import HTTPStatus

import pytest

from server import ome_node, utils
from server.main import app, node_db
from server.plugins.ome_plugin import OMEPlugin
from server.schemas import ChannelResourcesResponse, Post
from server.subscriptions import Subscription
from tests.test_card_mapping import client, needs_database, node_with_database, run
from tests.test_subscriptions import subscribe

OWN = "ome.own-library"
GONE = "ome.gone-from-inn"
ON_INN = {
    "ome.another-library": [("Cells", 3), ("Genes", 7)],
    "ome.third-library": [("Fractions", 5)],
    OWN: [("Our own card", 9)],
}
SUBSCRIBED = "/api/imls/v2/resources/subscribed"


def a_post(channel: str, number: int, title: str, day: int) -> Post:
    return Post(
        id=number,
        channels=[channel],
        admin_contact="librarian@ome.test",
        subject=title,
        body=f"About {title.casefold()}.",
        attachments=[],
        date=datetime(2026, 12, day, tzinfo=UTC),
    )


@pytest.fixture(autouse=True)
def fake_inn(monkeypatch: pytest.MonkeyPatch) -> None:
    def all_posts(channel: str) -> list[Post]:
        if channel not in ON_INN:
            raise ome_node.ChannelNotFoundError(411, "No such group")
        return [
            a_post(channel, number, title, day)
            for number, (title, day) in enumerate(ON_INN[channel], start=1)
        ]

    monkeypatch.setattr(utils, "get_all_posts", all_posts)
    monkeypatch.setattr(utils.site_plugin, "newsgroups", {OWN: ""})


def following(*channels: str) -> list[Subscription]:
    since = datetime(2026, 12, 1, tzinfo=UTC)
    return [Subscription(channel=channel, since=since) for channel in channels]


def titles(answer: ChannelResourcesResponse) -> list[str]:
    return [item.title for item in answer.resources.items]


def test_the_cards_of_every_followed_channel_come_newest_first() -> None:
    answer = utils.subscribed_resources(
        following("ome.another-library", "ome.third-library"), page=1, per_page=10
    )
    assert titles(answer) == ["Genes", "Fractions", "Cells"]
    assert answer.resources.pagination.count == len(titles(answer))


def test_a_channel_followed_just_now_already_shows_its_older_cards() -> None:
    just_now = [Subscription(channel="ome.third-library", since=datetime.now(tz=UTC))]
    answer = utils.subscribed_resources(just_now, page=1, per_page=10)
    assert titles(answer) == ["Fractions"]


def test_the_cards_come_in_pages() -> None:
    subscriptions = following("ome.another-library", "ome.third-library")
    second = utils.subscribed_resources(subscriptions, page=2, per_page=2)
    assert titles(second) == ["Cells"]
    assert second.resources.pagination.count == 3
    assert second.resources.pagination.numPages == 2


def test_a_channel_gone_from_inn_gives_no_cards_but_stays_in_the_filter() -> None:
    answer = utils.subscribed_resources(
        following(GONE, "ome.third-library"), page=1, per_page=10
    )
    assert titles(answer) == ["Fractions"]
    [channel_filter, _subjects] = answer.resources.filters
    counts = {item.slug: item.numResources for item in channel_filter.items}
    assert counts == {GONE: 0, "ome.third-library": 1}


def test_the_own_channel_never_shows() -> None:
    answer = utils.subscribed_resources(
        following(OWN, "ome.third-library"), page=1, per_page=10
    )
    assert titles(answer) == ["Fractions"]


def test_without_subscriptions_there_are_no_cards() -> None:
    answer = utils.subscribed_resources([], page=1, per_page=10)
    assert titles(answer) == []
    assert answer.resources.pagination.count == 0


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_the_route_lists_the_followed_channels_and_never_saves(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def no_save(*_args: object) -> None:
        pytest.fail("Following a channel must never write into the CMS")

    monkeypatch.setattr(OMEPlugin, "save_resource", no_save)
    with node_with_database() as database:
        run(subscribe(database, "ome.another-library"))
        response = client().get(SUBSCRIBED, params={"per_page": 1})
        assert response.status_code == HTTPStatus.OK, response.text
        resources = response.json()["resources"]
        assert [item["title"] for item in resources["items"]] == ["Genes"]
        assert resources["pagination"]["count"] == 2


@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_the_route_needs_the_node_database() -> None:
    app.dependency_overrides[node_db] = lambda: None
    try:
        response = client().get(SUBSCRIBED)
    finally:
        app.dependency_overrides.pop(node_db, None)
    assert response.status_code == HTTPStatus.SERVICE_UNAVAILABLE
