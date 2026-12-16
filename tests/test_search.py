import sys
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from http import HTTPStatus
from types import TracebackType

import pytest
from fastapi.testclient import TestClient

from server import main, ome_node, utils
from server.main import app
from server.schemas import ChannelSummary, Post

client = TestClient(app)
SEARCH = "/api/imls/v2/resources/"

CARDS = {
    "ome.openstax": [
        ("Biology 2e", "A textbook on cells and genetics.", 3),
        ("Introduction to Python", "Programming for beginners.", 1),
    ],
    "ome.oapen_books": [("Think Python", "How to think like a computer scientist.", 2)],
    "ome.empty": [],
}


def a_post(channel: str, number: int, card: tuple[str, str, int]) -> Post:
    title, text, day = card
    return Post(
        id=number,
        channels=[channel],
        admin_contact="librarian@ome.test",
        subject=title,
        body=text,
        attachments=[],
        date=datetime(2026, 12, day, tzinfo=UTC),
    )


@pytest.fixture(autouse=True)
def three_channels(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    _slug, _description, plugin = next(iter(utils.get_channels()))
    reads: list[int] = []

    def channels_on_this_node() -> Iterator[tuple[str, str, object]]:
        for slug in CARDS:
            yield slug, f"Channel {slug}", plugin

    def last_posts(slug: str, num: int = 3) -> list[Post]:
        reads.append(num)
        posts = [a_post(slug, i + 1, card) for i, card in enumerate(CARDS[slug])]
        return sorted(posts, key=lambda post: post.date, reverse=True)[:num]

    def summary(slug: str) -> ChannelSummary:
        total = len(CARDS[slug])
        return ChannelSummary(
            name=slug,
            estimated_total_articles=total,
            first_article=1,
            last_article=total,
        )

    monkeypatch.setattr(utils, "get_channels_on_this_node", channels_on_this_node)
    monkeypatch.setattr(utils, "get_last_n_posts", last_posts)
    monkeypatch.setattr(
        utils, "get_all_posts", lambda slug: utils.get_last_n_posts(slug, sys.maxsize)
    )
    monkeypatch.setattr(utils, "channel_summary", summary)
    monkeypatch.setattr(utils.site_plugin, "newsgroups", dict.fromkeys(CARDS, ""))
    return reads


def search(params: dict[str, str | list[str]]) -> dict:
    response = client.get(SEARCH, params=params)
    assert response.status_code == HTTPStatus.OK
    return response.json()["resources"]


def titles(resources: dict) -> list[str]:
    return [item["title"] for item in resources["items"]]


def counts(resources: dict) -> dict[str, int]:
    (channel_filter,) = resources["filters"]
    return {item["slug"]: item["numResources"] for item in channel_filter["items"]}


def test_without_a_query_every_card_shows_newest_first() -> None:
    resources = search({})
    assert titles(resources) == ["Biology 2e", "Think Python", "Introduction to Python"]
    assert resources["pagination"]["count"] == len(titles(resources))


def test_a_query_matches_title_and_text_in_any_case() -> None:
    assert titles(search({"f.search": "PYTHON"})) == [
        "Think Python",
        "Introduction to Python",
    ]
    assert titles(search({"f.search": "genetics"})) == ["Biology 2e"]


def test_every_word_of_the_query_must_match() -> None:
    assert titles(search({"f.search": "python beginners"})) == [
        "Introduction to Python"
    ]
    assert titles(search({"f.search": "python cells"})) == []


def test_the_channel_filter_counts_the_matches_of_every_channel() -> None:
    resources = search({"f.search": "python", "channel": "ome.openstax"})
    assert titles(resources) == ["Introduction to Python"]
    assert counts(resources) == {
        "ome.openstax": 1,
        "ome.oapen_books": 1,
        "ome.empty": 0,
    }
    selected = [
        item["slug"] for item in resources["filters"][0]["items"] if item["isSelected"]
    ]
    assert selected == ["ome.openstax"]


def test_more_than_one_channel_can_be_selected() -> None:
    params = {"f.search": "python", "channel": ["ome.openstax", "ome.oapen_books"]}
    assert len(titles(search(params))) == 2


def test_per_page_limits_the_cards_but_not_the_count() -> None:
    resources = search({"per_page": "1"})
    assert titles(resources) == ["Biology 2e"]
    assert resources["pagination"]["count"] == 3


@pytest.mark.parametrize("per_page", ["0", "101"])
def test_per_page_out_of_range_is_refused(per_page: str) -> None:
    response = client.get(SEARCH, params={"per_page": per_page})
    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


def test_per_page_of_100_is_allowed() -> None:
    assert client.get(SEARCH, params={"per_page": "100"}).status_code == HTTPStatus.OK


def test_a_card_whose_date_is_none_is_left_out(monkeypatch: pytest.MonkeyPatch) -> None:
    with_dates = utils.get_last_n_posts

    def last_posts(slug: str, num: int = 3) -> list[Post]:
        posts = list(with_dates(slug, num))
        if slug == "ome.empty":
            undated = a_post(slug, 1, ("No date", "A card without a date.", 1))
            posts = [undated.model_copy(update={"date": None})]
        return posts

    monkeypatch.setattr(utils, "get_last_n_posts", last_posts)
    assert "No date" not in titles(search({}))


def test_a_channel_the_node_does_not_know_finds_nothing() -> None:
    resources = search({"channel": "ome.gone"})
    assert titles(resources) == []
    assert resources["pagination"]["count"] == 0
    assert counts(resources) == counts(search({}))


def test_without_a_query_a_channel_counts_only_its_own_cards() -> None:
    resources = search({"channel": "ome.openstax", "per_page": "1"})
    assert titles(resources) == ["Biology 2e"]
    assert resources["pagination"]["count"] == 2


def test_every_card_shows_the_logo_of_its_channel() -> None:
    _slug, _description, plugin = next(iter(utils.get_channels()))
    items = search({})["items"]
    assert items
    assert {item["thumbnail"] for item in items} == {plugin.logo}


def test_a_query_of_only_spaces_is_no_query(three_channels: list[int]) -> None:
    assert search({"f.search": "   "}) == search({})
    assert set(three_channels) == {30}


def test_tenant_gives_the_cards_of_that_channel(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    asked: list[str] = []

    def channel_resources(slug: str) -> object:
        asked.append(slug)
        return utils.search_resources("", [], 30)

    monkeypatch.setattr(main, "get_channel_resources", channel_resources)
    search({"tenant": "ome.openstax", "f.search": "python"})
    assert asked == ["ome.openstax"]


def test_without_a_query_it_reads_only_a_page_and_counts_every_card(
    three_channels: list[int],
) -> None:
    resources = search({"per_page": "1"})
    assert three_channels == [1, 1, 1]
    assert counts(resources) == {
        "ome.openstax": 2,
        "ome.oapen_books": 1,
        "ome.empty": 0,
    }


def test_a_query_reads_every_card_of_every_channel(
    three_channels: list[int],
) -> None:
    search({"f.search": "python"})
    assert three_channels == [sys.maxsize] * len(CARDS)


def test_a_query_finds_a_card_behind_many_newer_cards(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    oldest = datetime(2020, 1, 1, tzinfo=UTC)
    newer = [
        a_post("ome.openstax", number, ("Chemistry", "Atoms.", 1)).model_copy(
            update={"date": oldest + timedelta(days=number)}
        )
        for number in range(2, 151)
    ]
    only_match = a_post("ome.openstax", 1, ("Rare Python", "Snakes.", 1))
    every_card = [*reversed(newer), only_match.model_copy(update={"date": oldest})]
    monkeypatch.setattr(utils, "get_all_posts", lambda _slug: every_card)
    resources = search({"f.search": "rare", "channel": "ome.openstax"})
    assert titles(resources) == ["Rare Python"]
    assert resources["pagination"]["count"] == 1


class InnWithoutReadableDates:
    def group(self, name: str) -> tuple[int, int, int, str]:
        return 2, 1, 2, name

    def article(self, number: int) -> tuple[int, dict[str, str], str]:
        if number == 1:
            return number, {"Subject": "Python without a date"}, "Body"
        return number, {"Subject": "Python with a bad date", "Date": "soon"}, "Body"


class ClientWithoutReadableDates:
    def __enter__(self) -> InnWithoutReadableDates:
        return InnWithoutReadableDates()

    def __exit__(
        self,
        _type: type[BaseException] | None,
        _error: BaseException | None,
        _traceback: TracebackType | None,
    ) -> None:
        return None


def test_an_article_without_a_readable_date_is_found_with_the_date_of_the_node(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(ome_node, "ClientContextManager", ClientWithoutReadableDates)
    monkeypatch.setattr(utils, "get_all_posts", ome_node.get_all_posts)
    before = datetime.now(tz=UTC)
    items = search({"f.search": "python", "channel": "ome.empty"})["items"]
    assert sorted(item["title"] for item in items) == [
        "Python with a bad date",
        "Python without a date",
    ]
    for item in items:
        assert before <= datetime.fromisoformat(item["timestamp"]) <= datetime.now(UTC)
