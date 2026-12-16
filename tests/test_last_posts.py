from collections.abc import Callable, Iterator
from typing import Self

import pytest
from nntp import NNTPTemporaryError

from server import ome_node

ARTICLE = {"Subject": "A card", "Newsgroups": "ome.test", "From": "ome@test.org"}


class FakeNntp:
    def __init__(self) -> None:
        self.failure: NNTPTemporaryError | None = None
        self.last = 5
        self.gone: frozenset[int] = frozenset({4})
        self.gone_after_listing: frozenset[int] = frozenset()
        self.generation = 1
        self.articles_read: list[int] = []

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_exc: object) -> None:
        pass

    def group(self, _name: str) -> tuple[int, int, int, str]:
        return self.last - len(self.gone), 1, self.last, "ome.test"

    def message_id(self, number: int) -> str:
        return f"<{self.generation}.{number}@ome.test>"

    def over(self, numbers: tuple[int, int]) -> Iterator[tuple[int, dict[str, str]]]:
        first, last = numbers
        existing = [n for n in range(first, last + 1) if n not in self.gone]
        # As INN does: a range without any article is a 423, not an empty list
        if not existing:
            raise NNTPTemporaryError(423, f"No articles in {first}-{last}")
        return ((n, {"Message-ID": self.message_id(n)}) for n in existing)

    def stat(self, number: int) -> tuple[int, str]:
        if number in self.gone:
            raise NNTPTemporaryError(423, "No such article")
        return number, self.message_id(number)

    def article(self, number: int) -> tuple[int, dict, str]:
        if self.failure:
            raise self.failure
        if number in self.gone | self.gone_after_listing:
            raise NNTPTemporaryError(423, "No such article")
        self.articles_read.append(number)
        headers = {**ARTICLE, "Message-ID": self.message_id(number)}
        return number, headers, f"Card {number} of generation {self.generation}"


@pytest.fixture
def start_inn(monkeypatch: pytest.MonkeyPatch) -> Callable[[], FakeNntp]:
    """Starts a new fake INN with an empty post cache.

    CI repeats the body of a test with the same fixtures (--iterations), so each body
    calls it first: the cache and the reads of the run before would change the result.
    """

    def start() -> FakeNntp:
        fake = FakeNntp()
        monkeypatch.setattr(ome_node, "ClientContextManager", lambda: fake)
        ome_node.post_cache.clear()
        return fake

    return start


def newest_ids(num: int) -> list[int | None]:
    return [post.id for post in ome_node.get_last_n_posts("ome.test", num)]


def test_reads_the_newest_num_articles_newest_first(
    start_inn: Callable[[], FakeNntp],
) -> None:
    start_inn()
    assert newest_ids(1) == [5]


def test_skips_an_article_that_is_gone_and_goes_on_down(
    start_inn: Callable[[], FakeNntp],
) -> None:
    start_inn()
    assert newest_ids(3) == [5, 3, 2]


def test_skips_an_article_that_goes_between_the_listing_and_the_read(
    start_inn: Callable[[], FakeNntp],
) -> None:
    inn = start_inn()
    inn.gone_after_listing = frozenset({3})
    assert newest_ids(3) == [5, 2, 1]


def test_stops_at_the_first_article(start_inn: Callable[[], FakeNntp]) -> None:
    start_inn()
    assert newest_ids(10) == [5, 3, 2, 1]


def test_an_empty_group_gives_no_articles(start_inn: Callable[[], FakeNntp]) -> None:
    inn = start_inn()
    inn.last = 0
    inn.gone = frozenset()
    assert newest_ids(3) == []


def test_another_error_of_the_server_is_not_skipped(
    start_inn: Callable[[], FakeNntp],
) -> None:
    inn = start_inn()
    inn.failure = NNTPTemporaryError(403, "Internal fault")
    with pytest.raises(NNTPTemporaryError):
        newest_ids(3)


def test_a_second_read_asks_inn_for_no_article_again(
    start_inn: Callable[[], FakeNntp],
) -> None:
    inn = start_inn()
    newest_ids(10)
    inn.articles_read.clear()
    assert newest_ids(10) == [5, 3, 2, 1]
    assert inn.articles_read == []


def test_a_new_article_shows_and_is_the_only_one_read(
    start_inn: Callable[[], FakeNntp],
) -> None:
    inn = start_inn()
    newest_ids(10)
    inn.articles_read.clear()
    inn.last = 6
    assert newest_ids(10) == [6, 5, 3, 2, 1]
    assert inn.articles_read == [6]


def test_a_cancelled_article_in_the_cache_no_longer_shows(
    start_inn: Callable[[], FakeNntp],
) -> None:
    inn = start_inn()
    newest_ids(10)
    inn.gone = frozenset({4, 3})
    assert newest_ids(10) == [5, 2, 1]


def test_get_post_reads_a_card_once(start_inn: Callable[[], FakeNntp]) -> None:
    inn = start_inn()
    assert ome_node.get_post("ome.test", 5).id == 5
    assert ome_node.get_post("ome.test", 5).id == 5
    assert inn.articles_read == [5]


def test_get_post_of_a_cancelled_article_in_the_cache_is_missing(
    start_inn: Callable[[], FakeNntp],
) -> None:
    inn = start_inn()
    ome_node.get_post("ome.test", 5)
    inn.gone = frozenset({4, 5})
    with pytest.raises(NNTPTemporaryError) as raised:
        ome_node.get_post("ome.test", 5)
    assert raised.value.code == 423


def test_a_group_created_again_does_not_show_the_old_cards_of_its_numbers(
    start_inn: Callable[[], FakeNntp],
) -> None:
    inn = start_inn()
    newest_ids(10)
    ome_node.get_post("ome.test", 5)
    inn.generation = 2
    inn.articles_read.clear()
    bodies = [post.body for post in ome_node.get_last_n_posts("ome.test", 10)]
    assert bodies == [f"Card {n} of generation 2" for n in (5, 3, 2, 1)]
    assert ome_node.get_post("ome.test", 5).body == "Card 5 of generation 2"
    assert inn.articles_read == [5, 3, 2, 1]


def test_a_cancelled_newest_article_gives_the_one_below_it(
    start_inn: Callable[[], FakeNntp],
) -> None:
    inn = start_inn()
    inn.gone = frozenset({5})
    assert newest_ids(1) == [4]


def test_all_posts_reads_every_article_down_to_the_first(
    start_inn: Callable[[], FakeNntp],
) -> None:
    start_inn()
    assert [post.id for post in ome_node.get_all_posts("ome.test")] == [5, 3, 2, 1]


def test_all_posts_reads_down_to_the_first_of_many_articles(
    start_inn: Callable[[], FakeNntp],
) -> None:
    inn = start_inn()
    inn.last = 150
    ids = [post.id for post in ome_node.get_all_posts("ome.test")]
    assert len(ids) == 149
    assert ids[-1] == 1
