"""
The mapping between OME cards and CMS items: the table and the routes.

The table tests need a PostgreSQL, see ``OME_DATABASE_URL``. Every run of a test
makes a schema of its own inside the test, not in a fixture: CI repeats the body
of a test with the same fixtures (``--iterations``) and on parallel threads, and
each run must start empty. The plugins and INN are fakes of a few lines, like in
``test_save_card.py``.

psycopg's async connections need a selector event loop, which Windows does not
use by default, so the tests ask for one.
"""

import asyncio
import logging
import os
import uuid
from collections.abc import AsyncIterator, Coroutine, Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from http import HTTPStatus
from types import MappingProxyType
from typing import ClassVar, Self, override

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg import sql
from psycopg.conninfo import make_conninfo
from psycopg_pool import AsyncConnectionPool

from server import card_mapping, db, ome_node
from server.card_mapping import CardMapping
from server.main import app, current_plugin, node_db
from server.plugins.ome_plugin import (
    CardAlreadySavedError,
    EducationResource,
    ItemNotFoundError,
    OMEPlugin,
    SavedItem,
)
from server.schemas import Attachment, Post

URL = os.getenv("OME_DATABASE_URL")
needs_database = pytest.mark.skipif(not URL, reason="set OME_DATABASE_URL")

CHANNEL = "ome.odisee"
ITEM_URL = "http://localhost:4001/handle/123456789/3"
ITEM = SavedItem(
    cms_id="a5f462bd-34f9-4d31-a888-93353c08748d",
    cms_url="http://localhost:4001/items/a5f462bd-34f9-4d31-a888-93353c08748d",
)
OTHER_ITEM = SavedItem(
    cms_id="6bb452d9-d7e5-4f34-a534-630dbb6d4d31",
    cms_url="http://localhost:4001/items/6bb452d9-d7e5-4f34-a534-630dbb6d4d31",
)


def run[T](coroutine: Coroutine[object, object, T]) -> T:
    return asyncio.run(coroutine, loop_factory=asyncio.SelectorEventLoop)


@contextmanager
def fresh_database() -> Iterator[str]:
    """The conninfo of a fresh schema with every migration applied."""
    assert URL
    schema = f"test_{uuid.uuid4().hex[:12]}"
    with psycopg.connect(URL, autocommit=True) as conn:
        db.migrate(conn, schema)
        try:
            yield make_conninfo(URL, options=f"-c search_path={schema}")
        finally:
            drop = sql.SQL("DROP SCHEMA IF EXISTS {} CASCADE")
            conn.execute(drop.format(sql.Identifier(schema)))


async def remember(
    conninfo: str, message_id: str, item: SavedItem, source: card_mapping.Source
) -> None:
    """Write a row on a connection of its own, like one request of the node."""
    async with await psycopg.AsyncConnection.connect(conninfo, autocommit=True) as c:
        await card_mapping.remember(c, message_id, item, CHANNEL, source)


async def by_message_id(conninfo: str, message_id: str) -> CardMapping | None:
    async with await psycopg.AsyncConnection.connect(conninfo) as conn:
        return await card_mapping.by_message_id(conn, message_id)


async def by_cms_id(conninfo: str, cms_id: str) -> CardMapping | None:
    async with await psycopg.AsyncConnection.connect(conninfo) as conn:
        return await card_mapping.by_cms_id(conn, cms_id)


# ---------- the table ----------


@needs_database
def test_a_mapping_is_found_in_both_directions() -> None:
    with fresh_database() as database:
        run(remember(database, "<a@node.test>", ITEM, "saved"))

        found = run(by_message_id(database, "<a@node.test>"))
        assert found is not None
        assert (found.cms_id, found.cms_url) == (ITEM.cms_id, ITEM.cms_url)
        assert (found.channel, found.source) == (CHANNEL, "saved")
        assert run(by_cms_id(database, ITEM.cms_id)) == found


@needs_database
def test_an_unknown_article_or_item_is_not_found() -> None:
    with fresh_database() as database:
        run(remember(database, "<a@node.test>", ITEM, "saved"))
        assert run(by_message_id(database, "<unknown@node.test>")) is None
        assert run(by_cms_id(database, OTHER_ITEM.cms_id)) is None


@needs_database
def test_a_known_article_keeps_its_first_row() -> None:
    with fresh_database() as database:
        run(remember(database, "<a@node.test>", ITEM, "published"))
        run(remember(database, "<a@node.test>", OTHER_ITEM, "saved"))

        found = run(by_message_id(database, "<a@node.test>"))
        assert found is not None
        assert (found.cms_id, found.source) == (ITEM.cms_id, "published")


@needs_database
def test_the_newest_article_of_an_item_heads_its_thread() -> None:
    with fresh_database() as database:
        run(remember(database, "<first@node.test>", ITEM, "published"))
        run(remember(database, "<second@node.test>", ITEM, "published"))

        newest = run(by_cms_id(database, ITEM.cms_id))
        assert newest is not None
        assert newest.message_id == "<second@node.test>"


@needs_database
def test_a_source_other_than_published_or_saved_is_refused() -> None:
    with fresh_database() as database, pytest.raises(psycopg.errors.CheckViolation):
        run(remember(database, "<a@node.test>", ITEM, "imported"))


@needs_database
def test_the_mapping_survives_a_restart() -> None:
    async def write_then_read_with_two_pools(database: str) -> CardMapping | None:
        async with (
            AsyncConnectionPool(database, open=False) as before_restart,
            before_restart.connection() as conn,
        ):
            await card_mapping.remember(conn, "<a@node.test>", ITEM, CHANNEL, "saved")
        async with (
            AsyncConnectionPool(database, open=False) as after_restart,
            after_restart.connection() as conn,
        ):
            return await card_mapping.by_message_id(conn, "<a@node.test>")

    with fresh_database() as database:
        found = run(write_then_read_with_two_pools(database))
    assert found is not None
    assert found.cms_id == ITEM.cms_id


# ---------- create_post ----------


class FakeNNTP:
    """Stands in for the pooled NNTP client and keeps the headers of each post."""

    posted: ClassVar[list[dict[str, str]]] = []

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_exc: object) -> None:
        return None

    def post(self, headers: dict[str, str], body: str) -> str:
        assert body
        self.posted.append(headers)
        return "<new@node.test>"


def a_post() -> Post:
    return Post(
        id=None,
        channels=[CHANNEL],
        admin_contact="librarian@ome.test",
        subject="Introduction to AI",
        body="Introduction to AI",
        attachments=[],
        date=None,
    )


@pytest.mark.thread_unsafe(reason="replaces the NNTP client of ome_node")
@pytest.mark.parametrize(
    ("references", "header"),
    [
        pytest.param("", None, id="first article"),
        pytest.param("<old@node.test>", "<old@node.test>", id="same item again"),
    ],
)
def test_create_post_refers_to_an_earlier_article(
    monkeypatch: pytest.MonkeyPatch, references: str, header: str | None
) -> None:
    FakeNNTP.posted.clear()
    monkeypatch.setattr(ome_node, "ClientContextManager", FakeNNTP)
    assert ome_node.create_post(a_post(), references) == "<new@node.test>"
    [headers] = FakeNNTP.posted
    assert headers.get("References") == header
    assert headers["Newsgroups"] == CHANNEL


# ---------- the routes ----------


def node_log(
    caplog: pytest.LogCaptureFixture, level: int, text: str
) -> list[logging.LogRecord]:
    """The records of the node at this level whose message holds `text`."""
    return [
        record
        for record in caplog.records
        if record.name == "server.main"
        and record.levelno == level
        and text in record.getMessage()
    ]


def client() -> TestClient:
    return TestClient(app, backend_options={"loop_factory": asyncio.SelectorEventLoop})


@contextmanager
def node_with_database() -> Iterator[str]:
    """A fresh schema, and the routes get a pool on it, opened per request."""
    with fresh_database() as database:

        async def pool_per_request() -> AsyncIterator[AsyncConnectionPool]:
            async with AsyncConnectionPool(database, open=False) as pool:
                yield pool

        app.dependency_overrides[node_db] = pool_per_request
        try:
            yield database
        finally:
            app.dependency_overrides.pop(node_db, None)


class PublishingPlugin(OMEPlugin):
    """Publishes ITEM_URL as ITEM, without a CMS."""

    newsgroups: dict[str, str] = MappingProxyType({CHANNEL: "Test newsgroup"})

    @override
    def make_metadata_card_from_url(self, url: str) -> EducationResource:
        assert url == ITEM_URL
        return EducationResource(title="Introduction to AI", source_url=url)

    @override
    def summarize(self, card: EducationResource) -> str:
        return card.title

    @override
    def cms_item_from_url(self, url: str) -> SavedItem:
        assert url == ITEM_URL
        return ITEM


class UnknownItemPlugin(PublishingPlugin):
    @override
    def cms_item_from_url(self, url: str) -> SavedItem:
        msg = "No such item"
        raise ItemNotFoundError(msg)


def fake_inn(
    monkeypatch: pytest.MonkeyPatch, plugin: OMEPlugin
) -> list[tuple[str, str]]:
    """INN gives the articles the Message-IDs <1@…>, <2@…>, … in order.

    Returns the (Message-ID, References) of every post.
    """
    posts: list[tuple[str, str]] = []

    def fake_create_post(_post: Post, references: str = "") -> str:
        message_id = f"<{len(posts) + 1}@node.test>"
        posts.append((message_id, references))
        return message_id

    monkeypatch.setattr(ome_node, "plugin", plugin)
    monkeypatch.setattr(ome_node, "create_post", fake_create_post)
    return posts


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_publish_remembers_the_item_of_the_new_article(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    posts = fake_inn(monkeypatch, PublishingPlugin())
    with node_with_database() as database:
        response = client().post("/api/publish_url", json={"url": ITEM_URL})
        assert response.status_code == HTTPStatus.OK
        assert response.json() is True
        assert posts == [("<1@node.test>", "")]

        found = run(by_message_id(database, "<1@node.test>"))
    assert found is not None
    assert (found.cms_id, found.cms_url) == (ITEM.cms_id, ITEM.cms_url)
    assert (found.channel, found.source) == (CHANNEL, "published")


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_publishing_an_item_again_continues_its_thread(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    posts = fake_inn(monkeypatch, PublishingPlugin())
    with node_with_database() as database:
        for _ in range(3):
            response = client().post("/api/publish_url", json={"url": ITEM_URL})
            assert response.status_code == HTTPStatus.OK
        newest = run(by_cms_id(database, ITEM.cms_id))

    assert posts == [
        ("<1@node.test>", ""),
        ("<2@node.test>", "<1@node.test>"),
        ("<3@node.test>", "<2@node.test>"),
    ]
    assert newest is not None
    assert newest.message_id == "<3@node.test>"


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_publish_without_a_message_id_from_inn_remembers_nothing(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    """pynntp returns True when INN's reply has no Message-ID: nothing to map."""
    monkeypatch.setattr(ome_node, "plugin", PublishingPlugin())
    monkeypatch.setattr(ome_node, "create_post", lambda _post, _references="": True)
    with node_with_database() as database, caplog.at_level(logging.WARNING):
        response = client().post("/api/publish_url", json={"url": ITEM_URL})
        assert response.status_code == HTTPStatus.OK
        assert run(by_cms_id(database, ITEM.cms_id)) is None
    assert f"Published {ITEM_URL} without a Message-ID" in caplog.text


@pytest.mark.usefixtures("database_without_answer")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_publish_answers_true_when_the_database_fails_after_posting(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.clear()  # CI repeats the body with the same fixture
    posts = fake_inn(monkeypatch, PublishingPlugin())
    with caplog.at_level(logging.WARNING):
        response = client().post("/api/publish_url", json={"url": ITEM_URL})
    assert response.status_code == HTTPStatus.OK
    assert response.json() is True
    assert posts == [("<1@node.test>", "")]
    assert (
        len(node_log(caplog, logging.WARNING, f"{ITEM_URL} starts a new thread")) == 1
    )
    [lost_write] = node_log(caplog, logging.ERROR, "<1@node.test>")
    assert ITEM_URL in lost_write.getMessage()
    assert lost_write.exc_info is not None


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_publish_posts_nothing_when_the_cms_item_is_not_found(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The CMS is asked before INN, so a failure leaves no article without a row."""
    posts = fake_inn(monkeypatch, UnknownItemPlugin())
    with node_with_database():
        response = client().post("/api/publish_url", json={"url": ITEM_URL})
    assert response.status_code == HTTPStatus.NOT_FOUND
    assert posts == []


MESSAGE_ID = "<abc123@ome-node-a.example.org>"
SAVE_URL = f"/api/channel/{CHANNEL}/save"


def card_post() -> Post:
    card = EducationResource(title="Mobile App Development, les 7")
    return Post(
        id=7,
        message_id=MESSAGE_ID,
        channels=[CHANNEL],
        admin_contact="librarian@ome.test",
        subject=card.title,
        body="Summary",
        attachments=[
            Attachment(
                filename="metadata.json",
                mime_subtype="json",
                data=card.model_dump_json().encode(),
            )
        ],
        date=datetime(2026, 11, 21, tzinfo=UTC),
    )


class SavingPlugin(OMEPlugin):
    """Saves every card as ITEM and counts the calls, like a CMS would."""

    calls: ClassVar[list[str]] = []

    @override
    def save_resource(self, resource: EducationResource, ome_id: str) -> SavedItem:
        self.calls.append(ome_id)
        return ITEM


@contextmanager
def saving_plugin(monkeypatch: pytest.MonkeyPatch) -> Iterator[list[str]]:
    """The card is on the node, and the plugin saves it. Gives the plugin calls."""
    monkeypatch.setattr(ome_node, "get_post", lambda _channel, _number: card_post())
    SavingPlugin.calls.clear()
    app.dependency_overrides[current_plugin] = SavingPlugin
    try:
        yield SavingPlugin.calls
    finally:
        app.dependency_overrides.pop(current_plugin, None)


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_a_second_save_gives_409_without_asking_the_cms(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The table also knows an item that waits in a review workflow."""
    with saving_plugin(monkeypatch) as calls, node_with_database() as database:
        first = client().post(SAVE_URL, json={"id": 7})
        assert first.status_code == HTTPStatus.OK
        found = run(by_message_id(database, MESSAGE_ID))
        assert found is not None
        assert (found.cms_id, found.source) == (ITEM.cms_id, "saved")

        second = client().post(SAVE_URL, json={"id": 7})
        assert second.status_code == HTTPStatus.CONFLICT
        assert second.json() == {"detail": ITEM.model_dump()}
        assert calls == [MESSAGE_ID]


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_a_card_this_node_published_gives_409(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    with saving_plugin(monkeypatch) as calls, node_with_database() as database:
        run(remember(database, MESSAGE_ID, OTHER_ITEM, "published"))

        response = client().post(SAVE_URL, json={"id": 7})
        assert response.status_code == HTTPStatus.CONFLICT
        assert response.json() == {"detail": OTHER_ITEM.model_dump()}
        assert calls == []


class AlreadyInCmsPlugin(OMEPlugin):
    @override
    def save_resource(self, resource: EducationResource, ome_id: str) -> SavedItem:
        raise CardAlreadySavedError(ITEM)


@needs_database
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_an_item_the_cms_had_already_is_noted_as_saved(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(ome_node, "get_post", lambda _channel, _number: card_post())
    app.dependency_overrides[current_plugin] = AlreadyInCmsPlugin
    try:
        with node_with_database() as database:
            response = client().post(SAVE_URL, json={"id": 7})
            assert response.status_code == HTTPStatus.CONFLICT
            found = run(by_message_id(database, MESSAGE_ID))
            assert found is not None
            assert (found.cms_id, found.source) == (ITEM.cms_id, "saved")
    finally:
        app.dependency_overrides.pop(current_plugin, None)


@pytest.mark.usefixtures("database_without_answer")
@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_save_works_when_the_database_does_not_answer(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    caplog.clear()  # CI repeats the body with the same fixture
    with saving_plugin(monkeypatch) as calls, caplog.at_level(logging.WARNING):
        response = client().post(SAVE_URL, json={"id": 7})
    assert response.status_code == HTTPStatus.OK, response.text
    assert calls == [MESSAGE_ID]
    assert len(node_log(caplog, logging.WARNING, "Save asks the CMS only")) == 1
    [lost_write] = node_log(caplog, logging.ERROR, MESSAGE_ID)
    assert ITEM.cms_id in lost_write.getMessage()
    assert lost_write.exc_info is not None
