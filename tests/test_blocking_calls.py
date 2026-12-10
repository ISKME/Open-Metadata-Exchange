"""The routes call INN in a worker thread, so a slow INN does not block the loop."""

import asyncio
from collections.abc import Callable
from http import HTTPStatus

import pytest
from fastapi.testclient import TestClient

from server import main, ome_node

CHANNEL = "ome.odisee"
ROUTES = [
    ("/api/list", ome_node, "channels"),
    ("/channels", ome_node, "channels"),
    (f"/channel/{CHANNEL}", ome_node, "channel_summary"),
    (f"/api/channel/{CHANNEL}", main, "get_channel_summary"),
    (f"/api/imls/v2/collections/{CHANNEL}/0", main, "get_channel_summary"),
    (f"/api/imls/v2/collections/{CHANNEL}/0/resources", main, "get_channel_resources"),
    ("/api/imls/v2/collections/browse/", main, "browse_results"),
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
