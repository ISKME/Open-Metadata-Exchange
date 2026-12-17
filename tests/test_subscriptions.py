"""
Subscribe to a channel and keep it in the node database.

The table tests need a PostgreSQL, see ``OME_DATABASE_URL``. Like in
``test_card_mapping.py``, every run of a test makes a schema of its own inside the
test, because CI repeats the body of a test with the same fixtures
(``--iterations``). INN is a fake that knows a few channels.
"""

import logging
from collections.abc import Iterator
from http import HTTPStatus

import psycopg
import pytest
from psycopg_pool import AsyncConnectionPool

from server import ome_node, subscriptions, utils
from server.main import app, node_db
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


async def subscribe(conninfo: str, channel: str) -> Subscription:
    """Subscribe on a connection of its own, like one request of the node."""
    async with await psycopg.AsyncConnection.connect(conninfo, autocommit=True) as c:
        return await subscriptions.subscribe(c, channel)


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


def url(channel: str, action: str = "") -> str:
    """The URLs of the frontend: the channel, then an id it sends but nobody needs."""
    return f"/api/imls/v2/collections/{channel}/0" + (f"/{action}" if action else "")


def subscribed_list(**params: str | list[str]) -> dict:
    response = client().get("/api/imls/v2/collections/subscribed", params=params)
    assert response.status_code == HTTPStatus.OK, response.text
    return response.json()["collections"]


def is_subscribed(channel: str) -> bool:
    response = client().get(url(channel))
    assert response.status_code == HTTPStatus.OK, response.text
    return response.json()["collection"]["subscribed"]


@needs_database
@pytest.mark.usefixtures("fake_inn")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_subscribe_shows_on_the_channel_and_in_my_library() -> None:
    with node_with_database():
        assert not is_subscribed("ome.another-library")

        response = client().post(url("ome.another-library", "subscribe"))
        assert response.status_code == HTTPStatus.OK, response.text
        assert response.json()["subscribed"] is True
        assert response.json()["since"]

        assert is_subscribed("ome.another-library")
        collections = subscribed_list()
        assert collections["pagination"]["count"] == 1
        [item] = collections["items"]
        assert item["micrositeSlug"] == "ome.another-library"
        assert item["numResources"] == ON_INN["ome.another-library"]
        assert item["subscribed"] is True


@needs_database
@pytest.mark.usefixtures("fake_inn")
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
def test_an_unknown_channel_cannot_be_subscribed_to() -> None:
    with node_with_database() as database:
        response = client().post(url(UNKNOWN, "subscribe"))
        assert response.status_code == HTTPStatus.NOT_FOUND
        assert response.json() == {"detail": f"Channel {UNKNOWN} not found"}
        assert run(everything(database)) == []


@needs_database
@pytest.mark.usefixtures("fake_inn")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_my_library_searches_filters_and_pages() -> None:
    with node_with_database():
        for channel in ON_INN:
            client().post(url(channel, "subscribe"))

        def slugs(collections: dict) -> list[str]:
            return [item["micrositeSlug"] for item in collections["items"]]

        assert sorted(slugs(subscribed_list())) == sorted(ON_INN)
        assert slugs(subscribed_list(**{"f.search": "THIRD"})) == ["ome.third-library"]
        assert slugs(subscribed_list(tenant=["ome.another-library"])) == [
            "ome.another-library"
        ]
        first_page = subscribed_list(per_page="1", page="1")
        second_page = subscribed_list(per_page="1", page="2")
        assert first_page["pagination"]["count"] == len(ON_INN)
        assert first_page["pagination"]["numPages"] == len(ON_INN)
        assert sorted(slugs(first_page) + slugs(second_page)) == sorted(ON_INN)


@needs_database
@pytest.mark.usefixtures("fake_inn")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_a_channel_gone_from_inn_still_shows_so_it_can_be_unsubscribed() -> None:
    with node_with_database() as database:
        run(subscribe(database, "ome.gone-library"))
        [item] = subscribed_list()["items"]
        assert (item["micrositeSlug"], item["numResources"]) == ("ome.gone-library", 0)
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
        client().get("/api/imls/v2/collections/subscribed"),
    ):
        assert response.status_code == HTTPStatus.SERVICE_UNAVAILABLE
        assert response.json() == {"detail": "This node runs without a database"}
    # The channel page keeps working, with nothing subscribed
    assert not is_subscribed("ome.another-library")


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
    [channels] = [s for s in response.json()["sections"] if s["type"] == "Microsites"]
    return {channel["slug"]: channel["subscribed"] for channel in channels["data"]}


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
        ("GET", url("ome.another-library")),
        ("POST", url("ome.another-library", "subscribe")),
        ("POST", url("ome.another-library", "unsubscribe")),
        ("GET", "/api/imls/v2/collections/subscribed"),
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
