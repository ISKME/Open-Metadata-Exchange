from typing import Self

import pytest

from server import ome_node


class FakeINN:
    """Every group has the articles 1 to 20. It remembers which articles were read."""

    def __init__(self) -> None:
        self.read: list[int] = []

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_exc: object) -> None:
        pass

    def group(self, name: str) -> tuple[int, int, int, str]:
        return 20, 1, 20, name

    def article(self, number: int) -> tuple[int, dict[str, str], str]:
        self.read.append(number)
        return number, {"Subject": f"Card {number}"}, "Body"

    def over(self, numbers: tuple[int, int]) -> list[tuple[int, dict[str, str]]]:
        first, last = numbers
        return [(n, {"Message-ID": f"<{n}@fake>"}) for n in range(last, first - 1, -1)]

    def stat(self, number: int) -> tuple[int, str]:
        return number, f"<{number}@fake>"


def fake_inn(monkeypatch: pytest.MonkeyPatch) -> FakeINN:
    """A new fake INN for every run, so `--iterations` does not add up the reads."""
    inn = FakeINN()
    monkeypatch.setattr(ome_node, "ClientContextManager", lambda: inn)
    ome_node.post_cache.clear()
    return inn


@pytest.mark.thread_unsafe(reason="replaces ome_node.ClientContextManager")
def test_get_last_n_posts_reads_exactly_num_articles(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    inn = fake_inn(monkeypatch)
    posts = list(ome_node.get_last_n_posts("ome.odisee", 3))
    assert inn.read == [20, 19, 18]
    assert [post.id for post in posts] == [20, 19, 18]


@pytest.mark.thread_unsafe(reason="replaces ome_node.ClientContextManager")
def test_get_last_n_posts_stops_at_the_first_article(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    inn = fake_inn(monkeypatch)
    list(ome_node.get_last_n_posts("ome.odisee", 30))
    assert inn.read == list(range(20, 0, -1))
