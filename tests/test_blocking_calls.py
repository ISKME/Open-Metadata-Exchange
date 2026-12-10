"""The routes call INN and load plugins in a worker thread, so they do not block
the loop."""

import asyncio
from collections.abc import Callable
from http import HTTPStatus

import pytest
from fastapi.testclient import TestClient

from server import main, ome_node
from server.subscriptions import Subscription

CHANNEL = "ome.odisee"
ROUTES = [
    ("/channels", ome_node, "channels"),
    (f"/channel/{CHANNEL}", ome_node, "channel_summary"),
    ("/api/imls/v2/explore-oer-exchange/", main, "explore_summary"),
    (f"/api/imls/v2/resources/?channel={CHANNEL}", main, "search_resources"),
]


class InnCalledError(Exception):
    pass


def runs_on_the_event_loop() -> bool:
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return False
    return True


def recording(on_loop: list[bool]) -> Callable[..., None]:
    def call_inn(*_args: object, **_kwargs: object) -> None:
        on_loop.append(runs_on_the_event_loop())
        raise InnCalledError

    return call_inn


@pytest.mark.parametrize(("url", "module", "name"), ROUTES)
@pytest.mark.thread_unsafe(reason="replaces an INN call for every thread")
def test_the_inn_call_runs_off_the_event_loop(
    monkeypatch: pytest.MonkeyPatch, url: str, module: object, name: str
) -> None:
    on_loop: list[bool] = []
    monkeypatch.setattr(module, name, recording(on_loop))
    response = TestClient(main.app, raise_server_exceptions=False).get(url)
    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR
    assert on_loop == [False]


async def no_subscriptions(_pool: object) -> list[Subscription]:
    return []


@pytest.mark.thread_unsafe(reason="dependency_overrides belongs to the one app")
def test_the_subscribed_channels_load_the_plugins_off_the_event_loop(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    on_loop: list[bool] = []
    monkeypatch.setattr(main, "read_subscriptions", no_subscriptions)
    monkeypatch.setattr(main, "subscribed_channel_page", recording(on_loop))
    main.app.dependency_overrides[main.node_db] = object
    try:
        response = TestClient(main.app, raise_server_exceptions=False).get(
            "/api/imls/v2/channels/subscribed"
        )
    finally:
        main.app.dependency_overrides.pop(main.node_db, None)
    assert response.status_code == HTTPStatus.INTERNAL_SERVER_ERROR
    assert on_loop == [False]
