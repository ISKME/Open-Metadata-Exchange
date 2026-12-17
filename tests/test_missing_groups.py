"""One bad article or one missing group must not break the browse routes."""

import logging
from datetime import UTC, datetime, timedelta
from http import HTTPStatus
from typing import NoReturn, Self

import nntp
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from server import ome_node, utils
from server.main import app
from server.schemas import Channel, ChannelSummary, NewsgroupPost, Post

client = TestClient(app)


def an_article(headers: dict[str, str]) -> NewsgroupPost:
    return NewsgroupPost(id=7, channel="ome.odisee", headers=headers, body="Body")


def test_an_article_without_a_date_gets_the_date_of_the_server() -> None:
    before = datetime.now(tz=UTC)
    post = ome_node.from_post(an_article({"Subject": "No date"}))
    assert before <= post.date <= datetime.now(tz=UTC)


def test_an_article_with_an_unreadable_date_gets_the_date_of_the_server() -> None:
    before = datetime.now(tz=UTC)
    post = ome_node.from_post(an_article({"Date": "not a date"}))
    assert before <= post.date <= datetime.now(tz=UTC)


def test_an_article_keeps_its_own_date() -> None:
    post = ome_node.from_post(an_article({"Date": "Sat, 21 Nov 2026 20:00:00 +0100"}))
    assert post.date == datetime(2026, 11, 21, 19, tzinfo=UTC)


def test_a_date_without_a_time_zone_is_in_utc() -> None:
    post = ome_node.from_post(an_article({"Date": "Wed, 01 Jan 2020 10:00:00"}))
    assert post.date == datetime(2020, 1, 1, 10, tzinfo=UTC)


def test_an_article_with_a_latin_1_header_the_node_does_not_use_is_read() -> None:
    organization = b"Universit\xe9".decode("utf-8", "surrogateescape")
    post = ome_node.from_post(
        an_article({"Subject": "Card 7", "Organization": organization})
    )
    assert post.subject == "Card 7"


@pytest.fixture
def only_the_first_group_on_inn(monkeypatch: pytest.MonkeyPatch) -> str:
    """INN has the group of the first plugin only. The others raise 411 like INN."""
    first, _description, plugin = next(iter(utils.get_channels()))
    monkeypatch.setattr(utils, "site_plugin", plugin)  # the site of this node
    monkeypatch.setattr(
        utils, "channels_on_inn", lambda: iter([Channel(name=first, description="")])
    )

    def group_must_exist(slug: str) -> None:
        if slug != first:
            raise nntp.NNTPTemporaryError(411, f"No such group {slug}")

    def summary(slug: str) -> ChannelSummary:
        group_must_exist(slug)
        return ChannelSummary(
            name=slug, estimated_total_articles=1, first_article=1, last_article=1
        )

    def last_posts(slug: str, _num: int = 3) -> list[Post]:
        group_must_exist(slug)
        return [
            Post(
                id=1,
                channels=[slug],
                admin_contact="librarian@ome.test",
                subject="A card",
                body="Body",
                attachments=[],
                date=datetime(2026, 11, 24, tzinfo=UTC),
            )
        ]

    monkeypatch.setattr(utils, "channel_summary", summary)
    monkeypatch.setattr(utils, "get_last_n_posts", last_posts)
    return first


def test_explore_skips_a_group_that_is_missing_on_inn(
    only_the_first_group_on_inn: str,
) -> None:
    response = client.get("/api/imls/v2/explore-oer-exchange/")
    assert response.status_code == HTTPStatus.OK
    channels = response.json()["sections"][1]["data"]
    assert [channel["slug"] for channel in channels] == [only_the_first_group_on_inn]


def test_browse_skips_a_group_that_is_missing_on_inn(
    only_the_first_group_on_inn: str,
) -> None:
    response = client.get("/api/imls/v2/collections/browse/")
    assert response.status_code == HTTPStatus.OK
    collections = response.json()["collections"]
    assert [item["channel"] for item in collections["items"]] == [
        only_the_first_group_on_inn
    ]
    channel_filter = collections["filters"][0]["items"]
    assert [item["slug"] for item in channel_filter] == [only_the_first_group_on_inn]


LAST = 20  # the groups of the fake INN have the articles 1 to 20
Article = tuple[dict[str, str], str | bytes]  # headers and body, as pynntp gives them
MIME = {"MIME-Version": "1.0"}
MULTIPART = {**MIME, "Content-Type": 'multipart/mixed; boundary="b"'}
LATIN_1 = {**MIME, "Content-Type": "text/plain; charset=iso-8859-1"}
UNREADABLE: dict[str, Article] = {
    "multipart without text/plain": (
        MULTIPART,
        "--b\nContent-Type: text/html\n\n<p>Body</p>\n--b--\n",
    ),
    "latin-1 in quoted-printable": (
        {**LATIN_1, "Content-Transfer-Encoding": "quoted-printable"},
        "=E9t=E9",
    ),
    "latin-1 in 8bit, as bytes from pynntp": (
        {**LATIN_1, "Content-Transfer-Encoding": "8bit"},
        b"\xe9t\xe9",
    ),
    "utf-8 in 8bit": (
        {
            **MIME,
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Transfer-Encoding": "8bit",
        },
        "été",
    ),
    "json without a filename": (
        MULTIPART,
        (
            "--b\nContent-Type: text/plain\n\nBody\n"
            "--b\nContent-Type: application/json\n\n{}\n--b--\n"
        ),
    ),
    # pynntp decodes a raw 8bit header with surrogateescape
    "latin-1 in a raw 8bit header": (
        {"Subject": b"\xe9t\xe9".decode("utf-8", "surrogateescape")},
        "Body",
    ),
}
# The newest articles of the group: 20, 19, ... `None` is a cancelled one (423).
NEWEST = [
    pytest.param([None, None], id="two cancelled"),
    *(pytest.param([article], id=name) for name, article in UNREADABLE.items()),
]


class FakeINN:
    """A group with the articles 1 to 20, of which the newest are bad."""

    def __init__(self, newest: list[Article | None]) -> None:
        self.newest = newest

    def __enter__(self) -> Self:
        return self

    def __exit__(self, *_exc: object) -> None:
        pass

    def group(self, name: str) -> tuple[int, int, int, str]:
        return LAST, 1, LAST, name

    def article(self, number: int) -> tuple[int, dict[str, str], str | bytes]:
        if LAST - number < len(self.newest):
            article = self.newest[LAST - number]
            if article is None:
                raise nntp.NNTPTemporaryError(423, "No such article number")
            return number, *article
        return number, {"Subject": f"Card {number}"}, "Body"

    def over(self, numbers: tuple[int, int]) -> list[tuple[int, dict[str, str]]]:
        first, last = numbers
        return [(n, {"Message-ID": f"<{n}@fake>"}) for n in range(last, first - 1, -1)]

    def stat(self, number: int) -> tuple[int, str]:
        return number, f"<{number}@fake>"


def bad_newest_articles(
    monkeypatch: pytest.MonkeyPatch, newest: list[Article | None]
) -> str:
    """INN has only the group of the first plugin, with these newest articles."""
    first, _description, plugin = next(iter(utils.get_channels()))
    monkeypatch.setattr(utils, "site_plugin", plugin)  # the site of this node
    monkeypatch.setattr(
        utils, "channels_on_inn", lambda: iter([Channel(name=first, description="")])
    )
    monkeypatch.setattr(ome_node, "ClientContextManager", lambda: FakeINN(newest))
    ome_node.post_cache.clear()
    return first


def newest_good(newest: list[Article | None], num: int) -> list[int]:
    """The numbers of the `num` newest articles after the bad ones."""
    first_good = LAST - len(newest)
    return list(range(first_good, max(first_good - num, 0), -1))


@pytest.mark.parametrize("article", UNREADABLE.values(), ids=UNREADABLE.keys())
def test_each_unreadable_article_raises_validation_error(article: Article) -> None:
    headers, body = article
    with pytest.raises(ValidationError):
        ome_node.from_post(
            NewsgroupPost(id=LAST, channel="ome.odisee", headers=headers, body=body)
        )


@pytest.mark.parametrize("newest", NEWEST)
@pytest.mark.thread_unsafe(reason="replaces ome_node.ClientContextManager")
def test_get_last_n_posts_skips_cancelled_and_unreadable_articles(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
    newest: list[Article | None],
) -> None:
    channel = bad_newest_articles(monkeypatch, newest)
    with caplog.at_level(logging.INFO, logger=ome_node.__name__):
        posts = list(ome_node.get_last_n_posts(channel, 3))
    assert [post.id for post in posts] == newest_good(newest, 3)
    assert f"Skipping {channel}/{LAST}" in caplog.text


@pytest.mark.parametrize("article", UNREADABLE.values(), ids=UNREADABLE.keys())
@pytest.mark.thread_unsafe(reason="replaces ome_node.ClientContextManager")
def test_a_skipped_unreadable_article_logs_why(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
    article: Article,
) -> None:
    channel = bad_newest_articles(monkeypatch, [article])
    caplog.clear()  # CI repeats the body with the same fixture
    prefix = f"Skipping {channel}/{LAST}: this node cannot read it: "
    with caplog.at_level(logging.WARNING, logger=ome_node.__name__):
        list(ome_node.get_last_n_posts(channel, 1))
    [why] = [
        record.getMessage().removeprefix(prefix)
        for record in caplog.records
        if record.getMessage().startswith(prefix)
    ]
    assert why.strip()


@pytest.mark.parametrize("newest", NEWEST)
@pytest.mark.thread_unsafe(reason="replaces ome_node.ClientContextManager")
def test_get_last_n_posts_goes_on_down_to_the_first_article(
    monkeypatch: pytest.MonkeyPatch, newest: list[Article | None]
) -> None:
    channel = bad_newest_articles(monkeypatch, newest)
    posts = list(ome_node.get_last_n_posts(channel, LAST))
    assert [post.id for post in posts] == newest_good(newest, LAST)


@pytest.mark.parametrize(
    "code", [412, 420, 480], ids=["no group", "no article", "auth required"]
)
@pytest.mark.thread_unsafe(reason="replaces ome_node.ClientContextManager")
def test_get_last_n_posts_raises_other_nntp_errors(
    monkeypatch: pytest.MonkeyPatch, code: int
) -> None:
    channel = bad_newest_articles(monkeypatch, [])
    inn = FakeINN([])

    def article(_number: int) -> NoReturn:
        raise nntp.NNTPTemporaryError(code, "Not a missing article")

    monkeypatch.setattr(inn, "article", article)
    monkeypatch.setattr(ome_node, "ClientContextManager", lambda: inn)
    with pytest.raises(nntp.NNTPTemporaryError) as error:
        list(ome_node.get_last_n_posts(channel, 3))
    assert error.value.code == code


@pytest.mark.parametrize("newest", NEWEST)
@pytest.mark.thread_unsafe(reason="replaces ome_node.ClientContextManager and INN")
def test_explore_skips_cancelled_and_unreadable_articles(
    monkeypatch: pytest.MonkeyPatch, newest: list[Article | None]
) -> None:
    channel = bad_newest_articles(monkeypatch, newest)
    response = client.get("/api/imls/v2/explore-oer-exchange/")
    assert response.status_code == HTTPStatus.OK
    channels = response.json()["sections"][1]["data"]
    assert [item["slug"] for item in channels] == [channel]
    # a good article was read: without one, lastModified is a year ago
    last_modified = datetime.fromisoformat(channels[0]["lastModified"])
    assert datetime.now(tz=UTC) - last_modified < timedelta(days=1)


@pytest.mark.parametrize("newest", NEWEST)
@pytest.mark.thread_unsafe(reason="replaces ome_node.ClientContextManager and INN")
def test_browse_skips_cancelled_and_unreadable_articles(
    monkeypatch: pytest.MonkeyPatch, newest: list[Article | None]
) -> None:
    bad_newest_articles(monkeypatch, newest)
    response = client.get("/api/imls/v2/collections/browse/", params={"per_page": 3})
    assert response.status_code == HTTPStatus.OK
    items = response.json()["collections"]["items"]
    assert sorted(item["id"] for item in items) == sorted(newest_good(newest, 3))


@pytest.mark.parametrize("newest", NEWEST)
@pytest.mark.thread_unsafe(reason="replaces ome_node.ClientContextManager and INN")
def test_channel_resources_skip_cancelled_and_unreadable_articles(
    monkeypatch: pytest.MonkeyPatch, newest: list[Article | None]
) -> None:
    channel = bad_newest_articles(monkeypatch, newest)
    response = client.get(f"/api/imls/v2/collections/{channel}/0/resources")
    assert response.status_code == HTTPStatus.OK
    items = response.json()["resources"]["items"]
    assert [item["id"] for item in items] == newest_good(newest, 10)
