"""FastAPI opens the node database at start. Needs INN, like every app test."""

import logging
import os
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from psycopg_pool import AsyncConnectionPool

from server.main import app

needs_database = pytest.mark.skipif(
    not os.getenv("OME_DATABASE_URL"), reason="set OME_DATABASE_URL"
)


async def select_one(pool: AsyncConnectionPool) -> tuple[int] | None:
    async with pool.connection() as conn:
        cursor = await conn.execute("SELECT 1")
        return await cursor.fetchone()


@pytest.mark.thread_unsafe(reason="app.state belongs to the one app")
def test_the_app_starts_without_a_database(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    monkeypatch.delenv("OME_DATABASE_URL", raising=False)
    with caplog.at_level(logging.WARNING, logger="server.main"), TestClient(app):
        assert app.state.db is None
    assert "the node runs without its database" in caplog.text


def test_the_node_logs_reach_stderr() -> None:
    probe = (
        "import logging, server.main; logging.getLogger('server.utils').info('probe')"
    )
    run = subprocess.run(  # noqa: S603
        [sys.executable, "-c", probe],
        cwd=Path(__file__).parent.parent,
        capture_output=True,
        text=True,
        check=True,
    )
    assert "INFO server.utils: probe" in run.stderr


@needs_database
@pytest.mark.thread_unsafe(reason="one app with one pool for every thread")
def test_the_routes_get_an_async_pool_that_answers() -> None:
    with TestClient(app) as client:
        pool = app.state.db
        assert isinstance(pool, AsyncConnectionPool)
        assert client.portal.call(select_one, pool) == (1,)
    assert pool.closed
