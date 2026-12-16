import sys
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from http import HTTPStatus
from types import TracebackType

import pytest
from fastapi.testclient import TestClient

from server import ome_node, utils
from server.main import app
from server.plugins.ome_plugin import EducationResource
from server.schemas import Attachment, ChannelSummary, Post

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
SUBJECTS = {
    "Biology 2e": ["Biology"],
    "Introduction to Python": ["Computer Science"],
    "Think Python": ["Computer Science", "Mathematics"],
}


def metadata_json(title: str, text: str) -> list[Attachment]:
    card = EducationResource(
        title=title, description=text, subject_tags=SUBJECTS[title]
    )
    return [
        Attachment(
            filename="metadata.json",
            mime_subtype="json",
            data=card.model_dump_json().encode(),
        )
    ]


def a_post(channel: str, number: int, card: tuple[str, str, int]) -> Post:
    title, text, day = card
    return Post(
        id=number,
        channels=[channel],
        admin_contact="librarian@ome.test",
        subject=title,
        body=text,
        attachments=metadata_json(title, text) if title in SUBJECTS else [],
        date=datetime(2026, 12, day, tzinfo=UTC),
    )


def channel_cards(slug: str, num: int) -> list[Post]:
    posts = [a_post(slug, i + 1, card) for i, card in enumerate(CARDS[slug])]
    return sorted(posts, key=lambda post: post.date, reverse=True)[:num]


@pytest.fixture(autouse=True)
def three_channels(monkeypatch: pytest.MonkeyPatch) -> list[int]:
    _slug, _description, plugin = next(iter(utils.get_channels()))
    reads: list[int] = []

    def channels_on_this_node() -> Iterator[tuple[str, str, object]]:
        for slug in CARDS:
            yield slug, f"Channel {slug}", plugin

    def last_posts(slug: str, num: int = 3) -> list[Post]:
        reads.append(num)
        return channel_cards(slug, num)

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


def filter_counts(resources: dict, keyword: str) -> dict[str, int]:
    (found,) = [f for f in resources["filters"] if f["keyword"] == keyword]
    return {item["slug"]: item["numResources"] for item in found["items"]}


def counts(resources: dict) -> dict[str, int]:
    return filter_counts(resources, "channel")


def subject_counts(resources: dict) -> dict[str, int]:
    return filter_counts(resources, "subject")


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


def test_a_channel_of_another_library_is_searched_without_a_logo(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def peer_channels() -> Iterator[tuple[str, str, None]]:
        for slug in CARDS:
            yield slug, slug, None

    monkeypatch.setattr(utils, "get_channels_on_this_node", peer_channels)
    resources = search({"f.search": "python"})
    assert titles(resources) == ["Think Python", "Introduction to Python"]
    assert {item["thumbnail"] for item in resources["items"]} == {None}
    (channels,) = [f for f in resources["filters"] if f["keyword"] == "channel"]
    assert all(item["icons"] == [] for item in channels["items"])


def test_a_query_of_only_spaces_is_no_query() -> None:
    assert search({"f.search": "   "}) == search({})


@pytest.mark.parametrize("param", ["tenant", "query", "channels"])
def test_an_unknown_parameter_is_refused(param: str) -> None:
    response = client.get(SEARCH, params={param: "ome.openstax"})
    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


def test_without_a_query_the_channel_counts_hold_every_card_that_was_read() -> None:
    resources = search({"per_page": "1"})
    assert counts(resources) == {
        "ome.openstax": 2,
        "ome.oapen_books": 1,
        "ome.empty": 0,
    }


@pytest.mark.parametrize(
    "params",
    [{}, {"f.search": "python"}, {"page": "2", "per_page": "1"}, {"sort": "title"}],
)
def test_every_search_reads_every_card_of_every_channel(
    three_channels: list[int], params: dict[str, str]
) -> None:
    three_channels.clear()  # CI repeats the body with the same fixture
    search(params)
    assert three_channels == [sys.maxsize] * len(CARDS)


def test_the_subject_counts_do_not_change_with_the_page_or_the_sort() -> None:
    first_page = subject_counts(search({"per_page": "1"}))
    assert subject_counts(search({"per_page": "1", "page": "2"})) == first_page
    assert subject_counts(search({"sort": "title"})) == first_page


def test_a_subject_keeps_the_cards_with_that_subject() -> None:
    resources = search({"subject": "Computer Science"})
    assert titles(resources) == ["Think Python", "Introduction to Python"]
    assert resources["pagination"]["count"] == 2


def test_more_than_one_subject_keeps_the_cards_with_any_of_them() -> None:
    resources = search({"subject": ["Biology", "Mathematics"]})
    assert titles(resources) == ["Biology 2e", "Think Python"]


def test_the_subject_filter_counts_before_it_narrows_down() -> None:
    resources = search({"subject": "Biology"})
    assert subject_counts(resources) == {
        "Computer Science": 2,
        "Biology": 1,
        "Mathematics": 1,
    }


def test_the_subject_filter_follows_the_query_and_the_channels() -> None:
    resources = search({"f.search": "python", "channel": "ome.openstax"})
    assert subject_counts(resources) == {"Computer Science": 1}


def test_the_channel_counts_follow_the_subjects() -> None:
    assert counts(search({"subject": "Biology"})) == {
        "ome.openstax": 1,
        "ome.oapen_books": 0,
        "ome.empty": 0,
    }


@pytest.mark.parametrize(
    ("sort", "expected"),
    [
        ("newest", ["Biology 2e", "Think Python", "Introduction to Python"]),
        ("oldest", ["Introduction to Python", "Think Python", "Biology 2e"]),
        ("title", ["Biology 2e", "Introduction to Python", "Think Python"]),
    ],
)
def test_the_cards_come_in_the_chosen_order(sort: str, expected: list[str]) -> None:
    resources = search({"sort": sort})
    assert titles(resources) == expected
    assert resources["sortBy"] == sort


def test_an_unknown_sort_is_refused() -> None:
    response = client.get(SEARCH, params={"sort": "visits"})
    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


def test_a_page_shows_the_cards_after_the_pages_before_it() -> None:
    resources = search({"per_page": "2", "page": "2"})
    assert titles(resources) == ["Introduction to Python"]
    assert resources["pagination"] == {
        "count": 3,
        "numPages": 2,
        "page": 2,
        "perPage": 2,
        "perPageOptions": [2],
    }


def test_the_counts_and_pages_hold_only_the_cards_that_can_be_read(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def summary(slug: str) -> ChannelSummary:
        return ChannelSummary(
            name=slug, estimated_total_articles=50, first_article=1, last_article=50
        )

    monkeypatch.setattr(utils, "channel_summary", summary)
    pagination = search({"per_page": "2"})["pagination"]
    assert pagination["count"] == sum(len(cards) for cards in CARDS.values())
    assert pagination["numPages"] == 2


def test_a_page_past_the_last_one_is_empty() -> None:
    assert titles(search({"per_page": "2", "page": "3"})) == []


def test_page_0_is_refused() -> None:
    response = client.get(SEARCH, params={"page": "0"})
    assert response.status_code == HTTPStatus.UNPROCESSABLE_ENTITY


def test_each_card_carries_its_subjects() -> None:
    items = search({"f.search": "think"})["items"]
    assert [item["subjects"] for item in items] == [["Computer Science", "Mathematics"]]


def with_extra_card(monkeypatch: pytest.MonkeyPatch, extra: Post) -> None:
    # Not a wrapper of the current get_last_n_posts: CI repeats the body with the
    # same monkeypatch, so a wrapper would wrap itself and add the card twice.
    def with_extra(slug: str, num: int = 3) -> list[Post]:
        posts = channel_cards(slug, num)
        return [extra, *posts] if slug == "ome.empty" else posts

    monkeypatch.setattr(utils, "get_last_n_posts", with_extra)


def test_a_card_this_node_cannot_read_is_found_without_subjects(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    unreadable = Post(
        id=9,
        channels=["ome.empty"],
        admin_contact="librarian@ome.test",
        subject="From a newer node",
        body="",
        attachments=[
            Attachment(
                filename="metadata.json", mime_subtype="json", data=b'{"title": 5}'
            )
        ],
        date=datetime(2026, 12, 4, tzinfo=UTC),
    )
    with_extra_card(monkeypatch, unreadable)

    subjects = {item["title"]: item["subjects"] for item in search({})["items"]}
    assert subjects["From a newer node"] == []
    assert "From a newer node" not in titles(search({"subject": "Biology"}))


def test_the_title_sort_ignores_case(monkeypatch: pytest.MonkeyPatch) -> None:
    lowercase = a_post("ome.empty", 9, ("algebra notes", "", 4))
    with_extra_card(monkeypatch, lowercase)
    assert titles(search({"sort": "title"}))[:2] == ["algebra notes", "Biology 2e"]


def test_a_subject_twice_on_one_card_counts_the_card_once(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    card = EducationResource(
        title="Twice", description="", subject_tags=["Biology", "Biology"]
    )
    twice = Post(
        id=9,
        channels=["ome.empty"],
        admin_contact="librarian@ome.test",
        subject="Twice",
        body="",
        attachments=[
            Attachment(
                filename="metadata.json",
                mime_subtype="json",
                data=card.model_dump_json().encode(),
            )
        ],
        date=datetime(2026, 12, 4, tzinfo=UTC),
    )
    with_extra_card(monkeypatch, twice)
    resources = search({})
    assert subject_counts(resources)["Biology"] == 2
    assert next(i for i in resources["items"] if i["title"] == "Twice")["subjects"] == [
        "Biology"
    ]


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

    def over(self, numbers: tuple[int, int]) -> list[tuple[int, dict[str, str]]]:
        first, last = numbers
        return [
            (number, {"Message-ID": f"<undated-{number}@ome.test>"})
            for number in range(first, last + 1)
        ]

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
    ome_node.post_cache.clear()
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
