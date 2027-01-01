"""The OAI-PMH responder route (`GET /oai`, issue #398) and its XML answers."""

import xml.etree.ElementTree as ET
from collections.abc import Iterator
from datetime import UTC, datetime
from http import HTTPStatus

import nntp
import pytest
from fastapi.testclient import TestClient

from server import oai_pmh_responder, ome_node, utils
from server.main import app
from server.plugins.ome_plugin import EducationResource
from server.schemas import Attachment, ChannelSummary, Post

client = TestClient(app)
OAI_URL = "/oai"
CHANNEL = "ome.test"

NS = {
    "oai": oai_pmh_responder.OAI_NS,
    "oaiid": oai_pmh_responder.OAI_ID_NS,
    "oai_dc": oai_pmh_responder.OAI_DC_NS,
    "dc": oai_pmh_responder.DC_NS,
}


def metadata_json(card: EducationResource) -> list[Attachment]:
    return [
        Attachment(
            filename="metadata.json",
            mime_subtype="json",
            data=card.model_dump_json().encode(),
        )
    ]


def a_post(
    number: int, card: EducationResource, *, channel: str = CHANNEL, date: datetime
) -> Post:
    return Post(
        id=number,
        channels=[channel],
        admin_contact="librarian@ome.test",
        subject=card.title,
        body=card.description,
        attachments=metadata_json(card),
        date=date,
    )


CARD = EducationResource(
    title="Biology 2e",
    description="A textbook on cells and genetics.",
    authors=["Doe, Jane"],
    subject_tags=["Biology"],
    authoring_institution="Example U",
    source_url="https://example.org/biology-2e",
    spdx_license_expression="CC-BY-4.0",
)


@pytest.fixture(autouse=True)
def this_node(monkeypatch: pytest.MonkeyPatch) -> None:
    """One known channel, a predictable site name, no INN calls unless a test
    patches one of these back in."""
    monkeypatch.setattr(ome_node.plugin, "site_name", "Test OME Library")
    monkeypatch.setattr(ome_node.plugin, "librarian_contact", "librarian@ome.test")
    monkeypatch.setattr(ome_node.plugin, "newsgroups", {CHANNEL: "Test channel"})
    monkeypatch.setattr(
        utils,
        "get_channels_on_this_node",
        lambda: iter([(CHANNEL, "Test channel", ome_node.plugin)]),
    )


def oai(params: dict[str, str]) -> ET.Element:
    response = client.get(OAI_URL, params=params)
    assert response.status_code == HTTPStatus.OK
    assert response.headers["content-type"].startswith("application/xml")
    # The XML comes from this test's own route, via the TestClient, not the network.
    return ET.fromstring(response.content)  # noqa: S314


def error_code(root: ET.Element) -> str:
    error = root.find("oai:error", NS)
    assert error is not None, ET.tostring(root, encoding="unicode")
    return error.get("code", "")


def test_identify_announces_this_node(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(utils, "get_channels_on_this_node", lambda: iter(()))
    root = oai({"verb": "Identify"})
    identify = root.find("oai:Identify", NS)
    assert identify is not None
    assert identify.findtext("oai:repositoryName", "", NS) == "Test OME Library"
    assert identify.findtext("oai:baseURL", "", NS) == "http://testserver/oai"
    assert identify.findtext("oai:protocolVersion", "", NS) == "2.0"
    assert identify.findtext("oai:adminEmail", "", NS) == "librarian@ome.test"
    assert identify.findtext("oai:deletedRecord", "", NS) == "no"
    assert identify.findtext("oai:granularity", "", NS) == "YYYY-MM-DDThh:mm:ssZ"
    # No channel this node can read: falls back to the epoch rather than failing.
    assert identify.findtext("oai:earliestDatestamp", "", NS) == "1970-01-01T00:00:00Z"
    repo_id = identify.findtext(
        "oai:description/oaiid:oai-identifier/oaiid:repositoryIdentifier", "", NS
    )
    assert repo_id == "testserver"


def test_identify_finds_the_oldest_readable_article(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def summary(_channel: str) -> ChannelSummary:
        return ChannelSummary(
            name=CHANNEL, estimated_total_articles=1, first_article=5, last_article=5
        )

    def get_post(_channel: str, number: int) -> Post:
        assert number == 5
        return a_post(5, CARD, date=datetime(2020, 6, 1, tzinfo=UTC))

    monkeypatch.setattr(ome_node, "channel_summary", summary)
    monkeypatch.setattr(ome_node, "get_post", get_post)
    identify = oai({"verb": "Identify"}).find("oai:Identify", NS)
    assert identify.findtext("oai:earliestDatestamp", "", NS) == "2020-06-01T00:00:00Z"


def test_list_metadata_formats_is_oai_dc() -> None:
    formats = oai({"verb": "ListMetadataFormats"}).find("oai:ListMetadataFormats", NS)
    assert formats is not None
    prefix = formats.findtext("oai:metadataFormat/oai:metadataPrefix", "", NS)
    assert prefix == "oai_dc"


def test_list_sets_lists_the_channels() -> None:
    sets = oai({"verb": "ListSets"}).find("oai:ListSets", NS)
    assert [s.findtext("oai:setSpec", "", NS) for s in sets.findall("oai:set", NS)] == [
        CHANNEL
    ]


def test_list_sets_without_a_channel_is_no_set_hierarchy(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(utils, "get_channels_on_this_node", lambda: iter(()))
    assert error_code(oai({"verb": "ListSets"})) == "noSetHierarchy"


def test_get_record_returns_the_card_as_dublin_core(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    post = a_post(1, CARD, date=datetime(2026, 12, 1, tzinfo=UTC))
    monkeypatch.setattr(ome_node, "get_post", lambda _channel, _number: post)
    root = oai(
        {
            "verb": "GetRecord",
            "identifier": f"oai:testserver:{CHANNEL}:1",
            "metadataPrefix": "oai_dc",
        }
    )
    record = root.find("oai:GetRecord/oai:record", NS)
    assert record is not None
    header = record.find("oai:header", NS)
    assert header.findtext("oai:identifier", "", NS) == f"oai:testserver:{CHANNEL}:1"
    assert header.findtext("oai:datestamp", "", NS) == "2026-12-01T00:00:00Z"
    assert header.findtext("oai:setSpec", "", NS) == CHANNEL
    dc = record.find("oai:metadata/oai_dc:dc", NS)
    assert dc.findtext("dc:title", "", NS) == CARD.title
    assert dc.findtext("dc:creator", "", NS) == "Doe, Jane"
    assert dc.findtext("dc:subject", "", NS) == "Biology"
    assert dc.findtext("dc:publisher", "", NS) == "Example U"
    assert dc.findtext("dc:identifier", "", NS) == CARD.source_url
    assert dc.findtext("dc:rights", "", NS) == "CC-BY-4.0"


def test_get_record_unknown_identifier_is_id_does_not_exist(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def missing(_channel: str, _number: int) -> Post:
        raise nntp.NNTPTemporaryError(423, "No such article number")

    monkeypatch.setattr(ome_node, "get_post", missing)
    root = oai(
        {
            "verb": "GetRecord",
            "identifier": f"oai:testserver:{CHANNEL}:404",
            "metadataPrefix": "oai_dc",
        }
    )
    assert error_code(root) == "idDoesNotExist"


def test_get_record_a_cancelled_article_is_id_does_not_exist(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """OME tracks no deleted-record state: a cancelled article (edge case of
    #398) answers the same as one that never existed."""

    def cancelled(_channel: str, _number: int) -> Post:
        raise nntp.NNTPTemporaryError(423, "No such article number")

    monkeypatch.setattr(ome_node, "get_post", cancelled)
    root = oai(
        {
            "verb": "GetRecord",
            "identifier": f"oai:testserver:{CHANNEL}:1",
            "metadataPrefix": "oai_dc",
        }
    )
    assert error_code(root) == "idDoesNotExist"


def test_get_record_unknown_prefix_cannot_disseminate() -> None:
    root = oai(
        {
            "verb": "GetRecord",
            "identifier": f"oai:testserver:{CHANNEL}:1",
            "metadataPrefix": "mods",
        }
    )
    assert error_code(root) == "cannotDisseminateFormat"


def test_get_record_wrong_repository_is_id_does_not_exist() -> None:
    root = oai(
        {
            "verb": "GetRecord",
            "identifier": "oai:another-node:ome.test:1",
            "metadataPrefix": "oai_dc",
        }
    )
    assert error_code(root) == "idDoesNotExist"


def posts(*cards: tuple[int, EducationResource, datetime]) -> Iterator[Post]:
    for number, card, date in cards:
        yield a_post(number, card, date=date)


def test_list_records_returns_every_card(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        utils,
        "get_all_posts",
        lambda _channel: posts(
            (1, CARD, datetime(2026, 1, 1, tzinfo=UTC)),
            (2, CARD, datetime(2026, 2, 1, tzinfo=UTC)),
        ),
    )
    root = oai({"verb": "ListRecords", "metadataPrefix": "oai_dc"})
    records = root.findall("oai:ListRecords/oai:record", NS)
    assert [r.findtext("oai:header/oai:identifier", "", NS) for r in records] == [
        f"oai:testserver:{CHANNEL}:1",
        f"oai:testserver:{CHANNEL}:2",
    ]
    assert root.find("oai:ListRecords/oai:resumptionToken", NS) is None


def test_list_identifiers_has_no_metadata(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        utils,
        "get_all_posts",
        lambda _channel: posts((1, CARD, datetime(2026, 1, 1, tzinfo=UTC))),
    )
    root = oai({"verb": "ListIdentifiers", "metadataPrefix": "oai_dc"})
    identifiers = root.findall("oai:ListIdentifiers/oai:header", NS)
    assert len(identifiers) == 1
    assert root.find("oai:ListIdentifiers/oai:record", NS) is None


def test_list_records_filters_by_date_range(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        utils,
        "get_all_posts",
        lambda _channel: posts(
            (1, CARD, datetime(2026, 1, 1, tzinfo=UTC)),
            (2, CARD, datetime(2026, 6, 1, tzinfo=UTC)),
            (3, CARD, datetime(2026, 12, 1, tzinfo=UTC)),
        ),
    )
    root = oai(
        {
            "verb": "ListRecords",
            "metadataPrefix": "oai_dc",
            "from": "2026-03-01",
            "until": "2026-09-01",
        }
    )
    records = root.findall("oai:ListRecords/oai:record", NS)
    assert [r.findtext("oai:header/oai:identifier", "", NS) for r in records] == [
        f"oai:testserver:{CHANNEL}:2"
    ]


def test_list_records_filters_by_set(monkeypatch: pytest.MonkeyPatch) -> None:
    def all_posts(channel: str) -> Iterator[Post]:
        if channel == "ome.other":
            yield a_post(
                9, CARD, channel="ome.other", date=datetime(2026, 1, 1, tzinfo=UTC)
            )

    monkeypatch.setattr(utils, "get_all_posts", all_posts)
    # A set naming a channel with no matching posts: the same noRecordsMatch as
    # any other empty result, OAI-PMH 2.0 has no separate "no such set" error.
    assert (
        error_code(
            oai({"verb": "ListRecords", "metadataPrefix": "oai_dc", "set": CHANNEL})
        )
        == "noRecordsMatch"
    )
    # A set naming the channel that does have a post: only that one comes back.
    root = oai({"verb": "ListRecords", "metadataPrefix": "oai_dc", "set": "ome.other"})
    records = root.findall("oai:ListRecords/oai:record", NS)
    assert [r.findtext("oai:header/oai:identifier", "", NS) for r in records] == [
        "oai:testserver:ome.other:9"
    ]


def test_list_records_with_nothing_matching_is_no_records_match(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(utils, "get_all_posts", lambda _channel: iter(()))
    root = oai({"verb": "ListRecords", "metadataPrefix": "oai_dc"})
    assert error_code(root) == "noRecordsMatch"


def test_list_records_needs_a_metadata_prefix() -> None:
    assert error_code(oai({"verb": "ListRecords"})) == "badArgument"


def test_list_records_rejects_a_resumption_token() -> None:
    root = oai(
        {
            "verb": "ListRecords",
            "metadataPrefix": "oai_dc",
            "resumptionToken": "page-2",
        }
    )
    assert error_code(root) == "badResumptionToken"


def test_unknown_verb_is_bad_verb() -> None:
    assert error_code(oai({"verb": "Frobnicate"})) == "badVerb"


def test_missing_verb_is_bad_verb() -> None:
    assert error_code(oai({})) == "badVerb"


def test_request_element_echoes_the_verb_and_arguments() -> None:
    root = oai(
        {
            "verb": "GetRecord",
            "identifier": f"oai:testserver:{CHANNEL}:1",
            "metadataPrefix": "mods",
        }
    )
    request = root.find("oai:request", NS)
    assert request.get("verb") == "GetRecord"
    assert request.get("metadataPrefix") == "mods"
    assert request.text == "http://testserver/oai"


def test_request_element_has_no_verb_when_the_verb_itself_is_bad() -> None:
    request = oai({"verb": "Frobnicate"}).find("oai:request", NS)
    assert request.get("verb") is None
