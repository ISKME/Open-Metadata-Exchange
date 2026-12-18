from collections.abc import AsyncIterator, Iterator

import pytest
from psycopg_pool import AsyncConnectionPool

from server.get_ome_plugins import get_ome_plugins

UNREACHABLE_DATABASE = "postgresql://ome@127.0.0.1:1/ome"


@pytest.fixture
def fresh_plugins() -> Iterator[None]:
    """Run the plugin files again, before and after a test that changes them."""
    get_ome_plugins.cache_clear()
    yield
    get_ome_plugins.cache_clear()


@pytest.fixture
def openapi() -> dict:
    """/openapi.json of the app, fetched once before the threads of a parallel run.

    FastAPI builds the schema on the first request. Threads that build it at the same
    time can fail with a KeyError in its model name map.
    """
    from fastapi.testclient import TestClient  # noqa: PLC0415

    from server.main import app  # noqa: PLC0415

    return TestClient(app).get("/openapi.json").json()


@pytest.fixture
def database_without_answer() -> Iterator[None]:
    """The routes get a pool on a database that does not answer."""
    # Importing the app fills the NNTP pool, so only the tests that use it need INN.
    from server.main import app, node_db  # noqa: PLC0415

    async def pool_without_answer() -> AsyncIterator[AsyncConnectionPool]:
        pool = AsyncConnectionPool(UNREACHABLE_DATABASE, open=False, timeout=0.5)
        async with pool:
            yield pool

    app.dependency_overrides[node_db] = pool_without_answer
    try:
        yield
    finally:
        app.dependency_overrides.pop(node_db, None)
