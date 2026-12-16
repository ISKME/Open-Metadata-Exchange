"""
INN is a fake that knows two channels. The table and route tests need a PostgreSQL,
see ``OME_DATABASE_URL`` and ``test_card_mapping.py``.
"""

from collections.abc import AsyncIterator, Iterator
from datetime import UTC, datetime
from http import HTTPStatus

import psycopg
import pytest
from psycopg_pool import AsyncConnectionPool

from server import card_mapping, ome_node, utils
from server.main import app, node_db
from server.plugins.ome_plugin import SavedItem
from server.schemas import Post
from tests.test_card_mapping import (
    client,
    fresh_database,
    needs_database,
    node_with_database,
    run,
)
from tests.test_subscriptions import subscribe

ON_INN = {
    "ome.openstax": [("Biology 2e", 3), ("Statistics", 5)],
    "ome.mit_opencourseware": [("Linear Algebra", 7)],
}
GONE = "<gone@ome.test>"


def message_id(title: str) -> str:
    return f"<{title.casefold().replace(' ', '-')}@ome.test>"


def a_post(channel: str, number: int, title: str, day: int) -> Post:
    return Post(
        id=number,
        message_id=message_id(title),
        channels=[channel],
        admin_contact="librarian@ome.test",
        subject=title,
        body=f"About {title.casefold()}.",
        attachments=[],
        date=datetime(2026, 12, day, tzinfo=UTC),
    )


def posts_of(channel: str) -> list[Post]:
    return [
        a_post(channel, number, title, day)
        for number, (title, day) in enumerate(ON_INN[channel], start=1)
    ]


@pytest.fixture(autouse=True)
def fake_inn(monkeypatch: pytest.MonkeyPatch) -> None:
    def channels_on_this_node() -> Iterator[tuple[str, str, None]]:
        for slug in ON_INN:
            yield slug, slug, None

    def get_post(channel: str, article: int) -> Post:
        return posts_of(channel)[article - 1]

    monkeypatch.setattr(utils, "get_channels_on_this_node", channels_on_this_node)
    monkeypatch.setattr(utils, "get_all_posts", posts_of)
    monkeypatch.setattr(ome_node, "get_post", get_post)


async def save(
    conninfo: str, title: str, source: card_mapping.Source = "saved"
) -> None:
    item = SavedItem(cms_id=title, cms_url=f"https://cms.test/items/{title}")
    async with await psycopg.AsyncConnection.connect(conninfo, autocommit=True) as c:
        await card_mapping.remember(c, message_id(title), item, "ome.openstax", source)


async def saved_urls(conninfo: str, ids: list[str]) -> dict[str, str]:
    async with await psycopg.AsyncConnection.connect(conninfo) as conn:
        return await card_mapping.saved_urls(conn, ids)


async def all_saved(conninfo: str) -> list[str]:
    async with await psycopg.AsyncConnection.connect(conninfo) as conn:
        return [row.message_id for row in await card_mapping.all_saved(conn)]


# ---------- the table ----------


@needs_database
def test_only_saved_cards_have_a_saved_address() -> None:
    with fresh_database() as database:
        run(save(database, "Biology 2e"))
        run(save(database, "Statistics", source="published"))
        ids = [message_id("Biology 2e"), message_id("Statistics"), GONE]
        assert run(saved_urls(database, ids)) == {
            message_id("Biology 2e"): "https://cms.test/items/Biology 2e"
        }


@needs_database
def test_the_saved_cards_come_newest_save_first_without_published_ones() -> None:
    with fresh_database() as database:
        run(save(database, "Biology 2e"))
        run(save(database, "Statistics", source="published"))
        run(save(database, "Linear Algebra"))
        assert run(all_saved(database)) == [
            message_id("Linear Algebra"),
            message_id("Biology 2e"),
        ]


# ---------- the list of saved cards ----------


def titles(resources: dict) -> list[str]:
    return [item["title"] for item in resources["items"]]


def test_the_saved_list_keeps_the_save_order_and_counts_cards_not_on_inn() -> None:
    saved = [message_id("Biology 2e"), GONE, message_id("Linear Algebra")]
    answer = utils.saved_resources(saved, page=1, per_page=10)
    resources = answer.model_dump()["resources"]
    assert titles(resources) == ["Biology 2e", "Linear Algebra"]
    assert resources["pagination"]["count"] == 2
    assert resources["notOnNode"] == 1
    [channels, _subjects] = resources["filters"]
    assert {item["slug"]: item["numResources"] for item in channels["items"]} == {
        "ome.openstax": 1,
        "ome.mit_opencourseware": 1,
    }


def test_the_save_order_holds_across_pages() -> None:
    saved = [message_id("Biology 2e"), message_id("Linear Algebra")]
    second = utils.saved_resources(saved, page=2, per_page=1)
    assert titles(second.model_dump()["resources"]) == ["Linear Algebra"]


def test_a_card_in_two_channels_is_listed_once(monkeypatch: pytest.MonkeyPatch) -> None:
    def cross_posted(channel: str) -> list[Post]:
        return [a_post(channel, 1, "Biology 2e", 3)]

    monkeypatch.setattr(utils, "get_all_posts", cross_posted)
    answer = utils.saved_resources([message_id("Biology 2e")], page=1, per_page=10)
    assert titles(answer.model_dump()["resources"]) == ["Biology 2e"]
    assert answer.resources.notOnNode == 0


def test_every_card_carries_its_message_id() -> None:
    answer = utils.saved_resources([message_id("Statistics")], page=1, per_page=10)
    assert [item.messageId for item in answer.resources.items] == [
        message_id("Statistics")
    ]


# ---------- the routes ----------


def search() -> dict[str, str | None]:
    response = client().get("/api/imls/v2/resources/", params={"per_page": "10"})
    assert response.status_code == HTTPStatus.OK, response.text
    items = response.json()["resources"]["items"]
    return {item["title"]: item["savedUrl"] for item in items}


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_search_and_the_resource_page_show_which_cards_are_saved() -> None:
    with node_with_database() as database:
        run(save(database, "Biology 2e"))
        assert search() == {
            "Linear Algebra": None,
            "Statistics": None,
            "Biology 2e": "https://cms.test/items/Biology 2e",
        }
        page = client().get("/api/imls/v2/resources/ome.openstax/materials/1")
        assert page.status_code == HTTPStatus.OK, page.text
        assert page.json()["resource"]["savedUrl"] == (
            "https://cms.test/items/Biology 2e"
        )


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_the_saved_route_lists_the_saved_cards_with_their_address() -> None:
    with node_with_database() as database:
        run(save(database, "Biology 2e"))
        run(save(database, "Linear Algebra"))
        response = client().get("/api/imls/v2/resources/saved")
        assert response.status_code == HTTPStatus.OK, response.text
        items = response.json()["resources"]["items"]
        assert [(item["title"], item["savedUrl"]) for item in items] == [
            ("Linear Algebra", "https://cms.test/items/Linear Algebra"),
            ("Biology 2e", "https://cms.test/items/Biology 2e"),
        ]


@pytest.fixture
def without_database() -> Iterator[None]:
    app.dependency_overrides[node_db] = lambda: None
    try:
        yield
    finally:
        app.dependency_overrides.pop(node_db, None)


@pytest.mark.usefixtures("without_database")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_without_a_database_search_works_and_nothing_is_saved() -> None:
    assert set(search().values()) == {None}
    response = client().get("/api/imls/v2/resources/saved")
    assert response.status_code == HTTPStatus.SERVICE_UNAVAILABLE


@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_search_works_when_the_database_does_not_answer() -> None:
    async def pool_without_answer() -> AsyncIterator[AsyncConnectionPool]:
        unreachable = "postgresql://ome@127.0.0.1:1/ome"
        async with AsyncConnectionPool(unreachable, open=False, timeout=0.5) as pool:
            yield pool

    app.dependency_overrides[node_db] = pool_without_answer
    try:
        assert set(search().values()) == {None}
    finally:
        app.dependency_overrides.pop(node_db, None)


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_the_newest_save_comes_first_even_for_an_older_card() -> None:
    with node_with_database() as database:
        run(save(database, "Linear Algebra"))
        run(save(database, "Biology 2e"))
        response = client().get("/api/imls/v2/resources/saved")
        assert response.status_code == HTTPStatus.OK, response.text
        assert titles(response.json()["resources"]) == ["Biology 2e", "Linear Algebra"]


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_the_subscribed_list_shows_which_cards_are_saved() -> None:
    with node_with_database() as database:
        run(subscribe(database, "ome.openstax"))
        run(save(database, "Biology 2e"))
        response = client().get("/api/imls/v2/resources/subscribed")
        assert response.status_code == HTTPStatus.OK, response.text
        items = response.json()["resources"]["items"]
        assert {item["title"]: item["savedUrl"] for item in items} == {
            "Statistics": None,
            "Biology 2e": "https://cms.test/items/Biology 2e",
        }
