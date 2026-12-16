"""The NNTP connection pool closes the connections it does not keep (#451).

A fake NNTP client stands in for INN, and every test makes a pool of its own, so
the pool of the node is not touched and the tests can run on parallel threads.
"""

import pytest
from nntp import NNTPError
from pond import Pond

from server import connection_pool

POOL_SIZE = 2


class FakeNNTP:
    """Remembers how it was closed: by QUIT, or by closing the socket."""

    def __init__(self, host: str, **_kwargs: object) -> None:
        self.host = host
        self.closed_by: str | None = None
        self.quit_fails = False

    def date(self) -> str:  # validate() asks the date
        return "20261208120000"

    def quit(self) -> None:
        if self.quit_fails:
            msg = "connection lost"
            raise NNTPError(msg)
        self.closed_by = "quit"

    def close(self) -> None:
        self.closed_by = "close"


@pytest.fixture
def pool(monkeypatch: pytest.MonkeyPatch) -> tuple[Pond, connection_pool.ClientFactory]:
    monkeypatch.setattr(connection_pool, "NNTPClient", FakeNNTP)
    monkeypatch.delenv("NNTP_SERVER", raising=False)
    pond = Pond(borrowed_timeout=2, time_between_eviction_runs=-1, thread_daemon=True)
    factory = connection_pool.ClientFactory(pooled_maxsize=POOL_SIZE, least_one=True)
    pond.register(factory)
    return pond, factory


@pytest.mark.thread_unsafe(reason="replaces NNTPClient of connection_pool")
def test_borrowing_more_than_the_pool_holds_closes_the_extra_ones(
    pool: tuple[Pond, connection_pool.ClientFactory],
) -> None:
    pond, factory = pool
    borrowed = [pond.borrow(factory) for _ in range(POOL_SIZE + 3)]  # does not wait
    clients = [pooled.keeped_object for pooled in borrowed]
    assert len({id(client) for client in clients}) == POOL_SIZE + 3

    for pooled in borrowed:
        pond.recycle(pooled, factory)

    # The pool keeps POOL_SIZE connections open and closes the others
    closed = [client for client in clients if client.closed_by]
    assert len(closed) == 3
    assert {client.closed_by for client in closed} == {"quit"}
    assert pond.pooled_object_size(factory) == POOL_SIZE


@pytest.mark.thread_unsafe(reason="replaces NNTPClient of connection_pool")
def test_a_connection_that_cannot_quit_is_closed(
    pool: tuple[Pond, connection_pool.ClientFactory],
) -> None:
    pond, factory = pool
    borrowed = [pond.borrow(factory) for _ in range(POOL_SIZE + 1)]
    extra = borrowed[-1].keeped_object
    extra.quit_fails = True
    for pooled in borrowed:
        pond.recycle(pooled, factory)
    assert extra.closed_by == "close"


@pytest.mark.thread_unsafe(reason="replaces NNTPClient of connection_pool")
def test_inn_is_asked_on_ipv4_by_default(
    pool: tuple[Pond, connection_pool.ClientFactory],
) -> None:
    pond, factory = pool
    assert pond.borrow(factory).keeped_object.host == "127.0.0.1"
