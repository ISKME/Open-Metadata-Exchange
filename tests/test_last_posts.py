from types import TracebackType

import pytest
from nntp import NNTPTemporaryError

from server import ome_node

ARTICLE = {"Subject": "A card", "Newsgroups": "ome.test", "From": "ome@test.org"}


class FakeNntp:
    failure: NNTPTemporaryError | None = None

    def group(self, _name: str) -> tuple[int, int, int, str]:
        return 4, 1, 5, "ome.test"

    def article(self, number: int) -> tuple[int, dict, str]:
        if self.failure:
            raise self.failure
        if number == 4:
            raise NNTPTemporaryError(423, "No such article")
        return number, ARTICLE, f"Card {number}"


class FakeClient:
    def __enter__(self) -> FakeNntp:
        return FakeNntp()

    def __exit__(
        self,
        _type: type[BaseException] | None,
        _error: BaseException | None,
        _traceback: TracebackType | None,
    ) -> None:
        return None


@pytest.fixture(autouse=True)
def fake_nntp(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(ome_node, "ClientContextManager", FakeClient)


def test_reads_the_newest_num_articles_newest_first() -> None:
    assert [post.id for post in ome_node.get_last_n_posts("ome.test", 1)] == [5]


def test_skips_an_article_that_is_gone_and_goes_on_down() -> None:
    assert [post.id for post in ome_node.get_last_n_posts("ome.test", 3)] == [5, 3, 2]


def test_stops_at_the_first_article() -> None:
    assert [post.id for post in ome_node.get_last_n_posts("ome.test", 10)] == [
        5,
        3,
        2,
        1,
    ]


def test_another_error_of_the_server_is_not_skipped(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(FakeNntp, "failure", NNTPTemporaryError(403, "Internal fault"))
    with pytest.raises(NNTPTemporaryError):
        list(ome_node.get_last_n_posts("ome.test", 3))


def test_all_posts_reads_every_article_down_to_the_first() -> None:
    assert [post.id for post in ome_node.get_all_posts("ome.test")] == [5, 3, 2, 1]


def test_all_posts_reads_down_to_the_first_of_many_articles(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        FakeNntp, "group", lambda _self, _name: (150, 1, 150, "ome.test")
    )
    ids = [post.id for post in ome_node.get_all_posts("ome.test")]
    assert len(ids) == 149
    assert ids[-1] == 1
