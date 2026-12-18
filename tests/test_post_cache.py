from datetime import UTC, datetime

import pytest

from server.post_cache import PostCache
from server.schemas import Post


def a_post(number: int) -> Post:
    return Post(
        id=number,
        channels=["ome.test"],
        admin_contact="ome@test.org",
        subject=f"Card {number}",
        body="",
        attachments=[],
        date=datetime(2026, 12, 8, tzinfo=UTC),
    )


def test_gives_back_what_was_put_in_for_that_channel_and_number() -> None:
    cache = PostCache(max_size=2)
    cache.put("ome.a", 1, "<1>", a_post(1))
    assert cache.get("ome.a", 1, "<1>") == a_post(1)
    assert cache.get("ome.b", 1, "<1>") is None
    assert cache.get("ome.a", 2, "<2>") is None


def test_drops_the_least_recently_used_when_full() -> None:
    cache = PostCache(max_size=2)
    cache.put("ome.a", 1, "<1>", a_post(1))
    cache.put("ome.a", 2, "<2>", a_post(2))
    cache.get("ome.a", 1, "<1>")
    cache.put("ome.a", 3, "<3>", a_post(3))
    assert len(cache) == 2
    assert cache.get("ome.a", 2, "<2>") is None
    assert cache.get("ome.a", 1, "<1>") is not None
    assert cache.get("ome.a", 3, "<3>") is not None


def test_clear_empties_it() -> None:
    cache = PostCache(max_size=2)
    cache.put("ome.a", 1, "<1>", a_post(1))
    cache.clear()
    assert len(cache) == 0


def test_a_number_with_another_message_id_is_a_miss() -> None:
    cache = PostCache(max_size=2)
    cache.put("ome.a", 1, "<old>", a_post(1))
    assert cache.get("ome.a", 1, "<new>") is None


def test_refuses_a_size_without_room() -> None:
    with pytest.raises(ValueError, match="room for one post"):
        PostCache(max_size=0)
