"""
Subscribe to a channel and keep it in the node database.

The table tests need a PostgreSQL, see ``OME_DATABASE_URL``. Like in
``test_card_mapping.py``, every run of a test makes a schema of its own inside the
test, because CI repeats the body of a test with the same fixtures
(``--iterations``). INN is a fake that knows a few channels.
"""

import logging
from collections.abc import Iterator
from datetime import UTC, datetime
from http import HTTPStatus

import psycopg
import pytest
from psycopg_pool import AsyncConnectionPool

from server import ome_node, subscriptions, utils
from server.main import NEWSGROUP_NAME_MAX_LENGTH, app, node_db
from server.schemas import ChannelSummary
from server.subscriptions import Subscription
from tests.test_card_mapping import (
    client,
    fresh_database,
    needs_database,
    node_with_database,
    run,
)

ON_INN = {"ome.another-library": 7, "ome.third-library": 3}
UNKNOWN = "ome.does-not-exist"
FOREIGN = "ome.another-library"
LONGEST = "ome." + "a" * (NEWSGROUP_NAME_MAX_LENGTH - len("ome."))


async def subscribe(conninfo: str, channel: str) -> Subscription:
    """Subscribe on a connection of its own, like one request of the node."""
    async with await psycopg.AsyncConnection.connect(conninfo, autocommit=True) as c:
        return await subscriptions.subscribe(c, channel)


async def subscribe_since(conninfo: str, channel: str, since: datetime) -> None:
    async with await psycopg.AsyncConnection.connect(conninfo, autocommit=True) as c:
        await c.execute(
            "INSERT INTO subscriptions (channel, since) VALUES (%s, %s)",
            [channel, since],
        )


async def unsubscribe(conninfo: str, channel: str) -> bool:
    async with await psycopg.AsyncConnection.connect(conninfo, autocommit=True) as c:
        return await subscriptions.unsubscribe(c, channel)


async def everything(conninfo: str) -> list[Subscription]:
    async with await psycopg.AsyncConnection.connect(conninfo) as conn:
        return await subscriptions.all_subscriptions(conn)


# ---------- the table ----------


@needs_database
def test_a_subscription_is_kept() -> None:
    with fresh_database() as database:
        made = run(subscribe(database, "ome.another-library"))
        assert made.channel == "ome.another-library"
        assert run(everything(database)) == [made]


@needs_database
def test_subscribing_again_keeps_the_first_since() -> None:
    with fresh_database() as database:
        first = run(subscribe(database, "ome.another-library"))
        again = run(subscribe(database, "ome.another-library"))
        assert again == first
        assert run(everything(database)) == [first]


@needs_database
def test_unsubscribe_tells_whether_there_was_a_subscription() -> None:
    with fresh_database() as database:
        run(subscribe(database, "ome.another-library"))
        assert run(unsubscribe(database, "ome.another-library")) is True
        assert run(unsubscribe(database, "ome.another-library")) is False
        assert run(everything(database)) == []


@needs_database
def test_the_newest_subscription_comes_first() -> None:
    with fresh_database() as database:
        older = run(subscribe(database, "ome.another-library"))
        newer = run(subscribe(database, "ome.third-library"))
        assert run(everything(database)) == [newer, older]


@needs_database
def test_a_subscription_survives_a_restart() -> None:
    async def with_new_pool(conninfo: str, channel: str | None) -> list[Subscription]:
        async with (
            AsyncConnectionPool(conninfo, open=False) as pool,
            pool.connection() as conn,
        ):
            if channel:
                await subscriptions.subscribe(conn, channel)
            return await subscriptions.all_subscriptions(conn)

    with fresh_database() as database:
        before = run(with_new_pool(database, "ome.another-library"))
        after = run(with_new_pool(database, None))
        assert after == before
        assert [s.channel for s in after] == ["ome.another-library"]


# ---------- the page of My Library ----------


def day(number: int) -> datetime:
    return datetime(2026, 12, number, tzinfo=UTC)


def page_slugs(found: list[Subscription], page: int, per_page: int) -> list[str]:
    answer = utils.subscribed_channel_page(found, page=page, per_page=per_page)
    return [item.slug for item in answer.items]


def test_a_plugin_channel_shows_its_description_and_another_its_slug() -> None:
    slug, description, _plugin = next(iter(utils.get_channels()))
    found = [
        Subscription(channel=slug, since=day(2)),
        Subscription(channel=FOREIGN, since=day(1)),
    ]
    answer = utils.subscribed_channel_page(found, page=1, per_page=10)
    assert [(item.slug, item.name) for item in answer.items] == [
        (slug, description),
        (FOREIGN, FOREIGN),
    ]
    assert answer.items[1].since == day(1)


def test_a_page_holds_the_subscriptions_after_the_pages_before_it() -> None:
    found = [Subscription(channel=f"ome.library{n}", since=day(n)) for n in (3, 2, 1)]
    assert page_slugs(found, page=2, per_page=1) == ["ome.library2"]
    assert page_slugs(found, page=4, per_page=1) == []


def test_no_subscriptions_give_one_empty_page() -> None:
    answer = utils.subscribed_channel_page([], page=1, per_page=9)
    assert answer.items == []
    assert (answer.pagination.count, answer.pagination.numPages) == (0, 1)


# ---------- the routes ----------


@pytest.fixture
def fake_inn(monkeypatch: pytest.MonkeyPatch) -> None:
    """INN carries the channels of ON_INN, with that many articles."""

    def channel_summary(name: str) -> ChannelSummary:
        if name not in ON_INN:
            raise ome_node.ChannelNotFoundError(411, "No such group")
        total = ON_INN[name]
        return ChannelSummary(
            name=name,
            estimated_total_articles=total,
            first_article=1,
            last_article=total,
        )

    monkeypatch.setattr(ome_node, "channel_summary", channel_summary)
    monkeypatch.setattr(utils, "channel_summary", channel_summary)
    # The site of this node needs a newsgroup, whatever plugin config.json names
    _slug, _description, plugin = next(iter(utils.get_channels()))
    monkeypatch.setattr(utils, "site_plugin", plugin)


SUBSCRIBED = "/api/imls/v2/channels/subscribed"


def url(channel: str, action: str) -> str:
    return f"/api/imls/v2/channels/{channel}/{action}"


def subscribed_list(**params: str) -> dict:
    response = client().get(SUBSCRIBED, params=params)
    assert response.status_code == HTTPStatus.OK, response.text
    return response.json()


def slugs(subscribed: dict) -> list[str]:
    return [item["slug"] for item in subscribed["items"]]


@needs_database
@pytest.mark.usefixtures("fake_inn", "explore_reads_on_inn")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_subscribe_shows_on_explore_and_in_my_library() -> None:
    with node_with_database():
        assert not is_subscribed("ome.another-library")

        response = client().post(url("ome.another-library", "subscribe"))
        assert response.status_code == HTTPStatus.OK, response.text
        assert response.json()["subscribed"] is True
        since = response.json()["since"]
        assert since

        assert is_subscribed("ome.another-library")
        subscribed = subscribed_list()
        assert subscribed["pagination"]["count"] == 1
        [item] = subscribed["items"]
        assert item == {"slug": FOREIGN, "name": FOREIGN, "since": since}


@needs_database
@pytest.mark.usefixtures("fake_inn")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_a_channel_of_a_plugin_shows_with_the_name_the_plugin_gives_it() -> None:
    slug, description, _plugin = next(iter(utils.get_channels()))
    with node_with_database() as database:
        run(subscribe(database, slug))
        [item] = subscribed_list()["items"]
        assert (item["slug"], item["name"]) == (slug, description)


@needs_database
@pytest.mark.usefixtures("fake_inn", "explore_reads_on_inn")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_unsubscribe_removes_it_also_a_second_time() -> None:
    with node_with_database():
        client().post(url("ome.another-library", "subscribe"))

        for _ in range(2):  # a second click is no error
            response = client().post(url("ome.another-library", "unsubscribe"))
            assert response.status_code == HTTPStatus.OK, response.text
            assert response.json() == {
                "channel": "ome.another-library",
                "subscribed": False,
                "since": None,
            }
        assert not is_subscribed("ome.another-library")
        assert subscribed_list()["items"] == []


@needs_database
@pytest.mark.usefixtures("fake_inn")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
@pytest.mark.parametrize("name", [UNKNOWN, LONGEST])
def test_an_unknown_channel_cannot_be_subscribed_to(name: str) -> None:
    with node_with_database() as database:
        response = client().post(url(name, "subscribe"))
        assert response.status_code == HTTPStatus.NOT_FOUND
        assert response.json() == {"detail": f"Channel {name} not found"}
        assert run(everything(database)) == []


@needs_database
@pytest.mark.usefixtures("fake_inn")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_a_group_on_inn_that_is_no_ome_group_cannot_be_subscribed_to(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def every_group_exists(name: str) -> ChannelSummary:
        return ChannelSummary(
            name=name, estimated_total_articles=0, first_article=1, last_article=0
        )

    monkeypatch.setattr(ome_node, "channel_summary", every_group_exists)
    with node_with_database() as database:
        response = client().post(url("local.test", "subscribe"))
        assert response.status_code == HTTPStatus.NOT_FOUND
        assert response.json() == {"detail": "Channel local.test not found"}
        assert run(everything(database)) == []


@pytest.mark.parametrize(
    "params", [{"tenant": "ome.another-library"}, {"per_page": "101"}, {"page": "0"}]
)
@pytest.mark.usefixtures("without_database")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_the_subscribed_list_refuses_an_unknown_or_bad_parameter(
    params: dict[str, str],
) -> None:
    response = client().get(SUBSCRIBED, params=params)
    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_my_library_pages_the_newest_subscription_first() -> None:
    newest_first = ["ome.another-library", "ome.third-library"]
    with node_with_database() as database:
        run(subscribe_since(database, "ome.third-library", day(1)))
        run(subscribe_since(database, "ome.another-library", day(2)))

        assert slugs(subscribed_list()) == newest_first
        first_page = subscribed_list(per_page="1", page="1")
        second_page = subscribed_list(per_page="1", page="2")
        assert first_page["pagination"]["count"] == len(newest_first)
        assert first_page["pagination"]["numPages"] == len(newest_first)
        assert slugs(first_page) + slugs(second_page) == newest_first


@needs_database
@pytest.mark.usefixtures("fake_inn")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_a_channel_gone_from_inn_still_shows_so_it_can_be_unsubscribed() -> None:
    with node_with_database() as database:
        run(subscribe(database, "ome.gone-library"))
        assert slugs(subscribed_list()) == ["ome.gone-library"]
        response = client().post(url("ome.gone-library", "unsubscribe"))
        assert response.status_code == HTTPStatus.OK
        assert run(everything(database)) == []


@pytest.fixture
def without_database() -> Iterator[None]:
    app.dependency_overrides[node_db] = lambda: None
    try:
        yield
    finally:
        app.dependency_overrides.pop(node_db, None)


@pytest.mark.usefixtures("fake_inn", "without_database")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_without_a_database_subscribing_answers_503() -> None:
    for response in (
        client().post(url("ome.another-library", "subscribe")),
        client().post(url("ome.another-library", "unsubscribe")),
        client().get(SUBSCRIBED),
    ):
        assert response.status_code == HTTPStatus.SERVICE_UNAVAILABLE
        assert response.json() == {"detail": "This node runs without a database"}


@pytest.fixture
def explore_reads_on_inn(monkeypatch: pytest.MonkeyPatch) -> None:
    def channels_on_this_node() -> Iterator[tuple[str, str, None]]:
        for slug in ON_INN:
            yield slug, slug, None

    monkeypatch.setattr(utils, "get_channels_on_this_node", channels_on_this_node)
    monkeypatch.setattr(utils, "get_last_n_posts", lambda _slug, _num=3: [])


def explore_subscribed() -> dict[str, bool]:
    response = client().get("/api/imls/v2/explore-oer-exchange/")
    assert response.status_code == HTTPStatus.OK, response.text
    [channels] = [s for s in response.json()["sections"] if s["type"] == "channels"]
    return {channel["slug"]: channel["subscribed"] for channel in channels["data"]}


def is_subscribed(channel: str) -> bool:
    return explore_subscribed()[channel]


@needs_database
@pytest.mark.usefixtures("fake_inn", "explore_reads_on_inn")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_explore_tells_which_channels_are_subscribed() -> None:
    with node_with_database() as database:
        run(subscribe(database, "ome.third-library"))
        assert explore_subscribed() == {
            "ome.another-library": False,
            "ome.third-library": True,
        }


@pytest.mark.usefixtures("fake_inn", "explore_reads_on_inn", "without_database")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_without_a_database_explore_shows_nothing_subscribed() -> None:
    assert not any(explore_subscribed().values())


@pytest.mark.usefixtures("fake_inn", "explore_reads_on_inn", "database_without_answer")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_explore_keeps_working_when_the_database_does_not_answer() -> None:
    assert explore_subscribed() == dict.fromkeys(ON_INN, False)


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("POST", url("ome.another-library", "subscribe")),
        ("POST", url("ome.another-library", "unsubscribe")),
        ("GET", SUBSCRIBED),
        ("GET", "/api/imls/v2/resources/saved"),
        ("GET", "/api/imls/v2/resources/subscribed"),
    ],
)
@pytest.mark.usefixtures("fake_inn", "database_without_answer")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_a_database_that_does_not_answer_gives_503(
    caplog: pytest.LogCaptureFixture, method: str, path: str
) -> None:
    caplog.clear()  # CI repeats the body with the same fixture
    with caplog.at_level(logging.ERROR, logger="server.main"):
        response = client().request(method, path)
    assert response.status_code == HTTPStatus.SERVICE_UNAVAILABLE
    assert response.json() == {"detail": "The node database does not answer"}
    [logged] = [
        record
        for record in caplog.records
        if record.name == "server.main"
        and record.levelno == logging.ERROR
        and path in record.getMessage()
    ]
    assert logged.exc_info is not None
