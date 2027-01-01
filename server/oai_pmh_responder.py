"""
Answer OAI-PMH 2.0 (https://www.openarchives.org/OAI/2.0/) requests with this
node's own cards, so an external harvester can pull them out (issue #398).

This is the opposite direction of `server/oai_pmh.py`, which *reads* another
repository for the plugins that bulk-import from one (DSpace, QUBES). That module's
XML shape is the model this one mirrors, just inverted into a responder: see its
`OAI_NS`, `is_deleted()` and the fixtures of `tests/test_oai_pmh.py` for what a
correct answer looks like.

Implemented verbs: Identify, ListMetadataFormats, GetRecord, ListRecords,
ListIdentifiers, ListSets. One metadata format: `oai_dc` (Dublin Core), mapped
field-by-field from `EducationResource` (the card this node already serializes
elsewhere, see `server/plugins/ome_plugin.py` and `server/utils.py:card_of`),
because the OAI-PMH spec requires every repository to support `oai_dc` and a
generic harvester defaults to asking for it.

Deliberately out of scope, see `specs/007-oai-pmh-responder/spec.md`:

* `resumptionToken` pagination. ListRecords/ListIdentifiers answer with a single,
  complete page and no token, which OAI-PMH allows (a token is only required for
  an incomplete list), but a channel with very many articles is therefore read in
  full for one request. A follow-up issue should add paging once that matters.
* Issue #399 (consuming OAI-PMH from the frontend) is not this module's concern.
"""

import xml.etree.ElementTree as ET
from collections.abc import Iterator, Mapping
from datetime import UTC, datetime
from urllib.parse import urlsplit

import nntp
from pydantic import ValidationError

from server import ome_node, utils
from server.oai_pmh import ID_DOES_NOT_EXIST, NO_RECORDS_MATCH
from server.plugins.ome_plugin import EducationResource
from server.schemas import Post

OAI_NS = "http://www.openarchives.org/OAI/2.0/"
OAI_ID_NS = "http://www.openarchives.org/OAI/2.0/oai-identifier"
OAI_DC_NS = "http://www.openarchives.org/OAI/2.0/oai_dc/"
DC_NS = "http://purl.org/dc/elements/1.1/"
XSI_NS = "http://www.w3.org/2001/XMLSchema-instance"

METADATA_PREFIX = "oai_dc"
# The literal value OAI-PMH's <granularity> element expects, not an example date.
GRANULARITY = "YYYY-MM-DDThh:mm:ssZ"
DATESTAMP_FORMAT = "%Y-%m-%dT%H:%M:%SZ"
# OME has no soft-delete: a cancelled article simply stops answering (idDoesNotExist).
DELETED_RECORD_POLICY = "no"
EPOCH = datetime(1970, 1, 1, tzinfo=UTC)

KNOWN_VERBS = frozenset(
    {
        "Identify",
        "ListMetadataFormats",
        "GetRecord",
        "ListRecords",
        "ListIdentifiers",
        "ListSets",
    }
)

BAD_VERB = "badVerb"
BAD_ARGUMENT = "badArgument"
BAD_RESUMPTION_TOKEN = "badResumptionToken"  # noqa: S105 -- an OAI-PMH error code, not a secret
CANNOT_DISSEMINATE_FORMAT = "cannotDisseminateFormat"
NO_SET_HIERARCHY = "noSetHierarchy"


class OAIPMHRequestError(Exception):
    """A request this responder cannot answer: becomes `<error code=...>`."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(f"{code}: {message}")
        self.code = code
        self.message = message


def to_utc(date: datetime) -> datetime:
    """`date`, assumed UTC already when it names no time zone."""
    return date if date.tzinfo else date.replace(tzinfo=UTC)


def datestamp(date: datetime | None) -> str:
    return to_utc(date or datetime.now(tz=UTC)).strftime(DATESTAMP_FORMAT)


def parse_oai_date(value: str | None) -> datetime | None:
    """A `from`/`until` argument, in either granularity OAI-PMH allows."""
    if not value:
        return None
    for fmt in (DATESTAMP_FORMAT, "%Y-%m-%d"):
        try:
            return datetime.strptime(value, fmt).replace(tzinfo=UTC)
        except ValueError:
            continue
    raise OAIPMHRequestError(BAD_ARGUMENT, f"Unreadable date {value!r}")


def repository_identifier(base_url: str) -> str:
    """The stable, opaque part of every identifier this node answers with."""
    return urlsplit(base_url).hostname or "ome"


def oai_identifier(repo_id: str, channel: str, number: int) -> str:
    return f"oai:{repo_id}:{channel}:{number}"


def parse_identifier(repo_id: str, identifier: str) -> tuple[str, int]:
    """The (channel, article number) of an `oai:<repo_id>:<channel>:<number>` id."""
    prefix = f"oai:{repo_id}:"
    if not identifier.startswith(prefix):
        raise OAIPMHRequestError(ID_DOES_NOT_EXIST, f"No record {identifier!r}")
    channel, _sep, number = identifier[len(prefix) :].rpartition(":")
    if not channel or not number.isdigit():
        raise OAIPMHRequestError(ID_DOES_NOT_EXIST, f"No record {identifier!r}")
    return channel, int(number)


def fetch_post(channel: str, number: int) -> Post:
    """The article, or `idDoesNotExist` when INN does not have it (cancelled or
    never existed): OME tracks no deleted-record state to answer anything finer.
    """
    try:
        return ome_node.get_post(channel, number)
    except nntp.NNTPTemporaryError as error:
        if not ome_node.is_missing(error):
            raise
        raise OAIPMHRequestError(
            ID_DOES_NOT_EXIST, f"No record for {channel}:{number}"
        ) from error


def earliest_datestamp() -> datetime:
    """The oldest article's date this node can read, across every channel.

    Reads only the first article of each channel (`channel_summary`'s
    `first_article`), not a full scan, so `Identify` stays cheap.
    """
    dates = []
    for slug, _description, _plugin in utils.get_channels_on_this_node():
        try:
            summary = ome_node.channel_summary(slug)
            post = ome_node.get_post(slug, summary.first_article)
        except nntp.NNTPTemporaryError as error:
            if not ome_node.is_missing(error):
                raise
            continue
        if post.date:
            dates.append(post.date)
    return min(dates) if dates else EPOCH


def card_for(post: Post) -> EducationResource:
    """The card of `post`, or what its headers give when `metadata.json` is
    unreadable by this version (a card from a newer plugin, for example)."""
    try:
        return utils.card_of(post)
    except ValidationError:
        return utils.card_from_headers(post)


def dc_metadata(card: EducationResource) -> ET.Element:
    """`<metadata>` with the card mapped field-by-field onto Dublin Core."""
    metadata = ET.Element("metadata")
    dc = ET.SubElement(
        metadata,
        "oai_dc:dc",
        {
            "xmlns:oai_dc": OAI_DC_NS,
            "xmlns:dc": DC_NS,
            "xmlns:xsi": XSI_NS,
            "xsi:schemaLocation": (
                f"{OAI_DC_NS} http://www.openarchives.org/OAI/2.0/oai_dc.xsd"
            ),
        },
    )

    def add(tag: str, text: str) -> None:
        if text:
            ET.SubElement(dc, f"dc:{tag}").text = text

    add("title", card.title)
    add("description", card.description)
    for author in card.authors:
        add("creator", author)
    for subject in card.subject_tags:
        add("subject", subject)
    add("publisher", card.authoring_institution)
    if card.creation_date:
        add("date", to_utc(card.creation_date).strftime(DATESTAMP_FORMAT))
    add("identifier", card.source_url)
    add("relation", card.version_url)
    add("rights", card.spdx_license_expression)
    return metadata


def header_element(repo_id: str, channel: str, post: Post) -> ET.Element:
    header = ET.Element("header")
    ET.SubElement(header, "identifier").text = oai_identifier(
        repo_id, channel, post.id or 0
    )
    ET.SubElement(header, "datestamp").text = datestamp(post.date)
    ET.SubElement(header, "setSpec").text = channel
    return header


def record_element(repo_id: str, channel: str, post: Post) -> ET.Element:
    record = ET.Element("record")
    record.append(header_element(repo_id, channel, post))
    record.append(dc_metadata(card_for(post)))
    return record


def identify(base_url: str) -> ET.Element:
    plugin = ome_node.plugin
    repo_id = repository_identifier(base_url)
    identify_el = ET.Element("Identify")
    ET.SubElement(identify_el, "repositoryName").text = plugin.site_name
    ET.SubElement(identify_el, "baseURL").text = base_url
    ET.SubElement(identify_el, "protocolVersion").text = "2.0"
    ET.SubElement(identify_el, "adminEmail").text = plugin.librarian_contact
    ET.SubElement(identify_el, "earliestDatestamp").text = datestamp(
        earliest_datestamp()
    )
    ET.SubElement(identify_el, "deletedRecord").text = DELETED_RECORD_POLICY
    ET.SubElement(identify_el, "granularity").text = GRANULARITY
    description = ET.SubElement(identify_el, "description")
    oai_id = ET.SubElement(
        description,
        "oai-identifier",
        {
            "xmlns": OAI_ID_NS,
            "xmlns:xsi": XSI_NS,
            "xsi:schemaLocation": (
                f"{OAI_ID_NS} http://www.openarchives.org/OAI/2.0/oai-identifier.xsd"
            ),
        },
    )
    ET.SubElement(oai_id, "scheme").text = "oai"
    ET.SubElement(oai_id, "repositoryIdentifier").text = repo_id
    ET.SubElement(oai_id, "delimiter").text = ":"
    sample_channel = utils.own_channel(plugin) or "ome.example"
    ET.SubElement(oai_id, "sampleIdentifier").text = oai_identifier(
        repo_id, sample_channel, 1
    )
    return identify_el


def list_metadata_formats(base_url: str, params: Mapping[str, str]) -> ET.Element:
    if identifier := params.get("identifier"):
        channel, number = parse_identifier(repository_identifier(base_url), identifier)
        fetch_post(channel, number)  # raises idDoesNotExist when it is not there
    formats = ET.Element("ListMetadataFormats")
    fmt = ET.SubElement(formats, "metadataFormat")
    ET.SubElement(fmt, "metadataPrefix").text = METADATA_PREFIX
    ET.SubElement(fmt, "schema").text = "http://www.openarchives.org/OAI/2.0/oai_dc.xsd"
    ET.SubElement(fmt, "metadataNamespace").text = OAI_DC_NS
    return formats


def require_known_format(metadata_prefix: str | None) -> None:
    if not metadata_prefix:
        raise OAIPMHRequestError(BAD_ARGUMENT, "metadataPrefix is required")
    if metadata_prefix != METADATA_PREFIX:
        raise OAIPMHRequestError(
            CANNOT_DISSEMINATE_FORMAT, f"Unknown metadataPrefix {metadata_prefix!r}"
        )


def get_record(base_url: str, params: Mapping[str, str]) -> ET.Element:
    identifier = params.get("identifier")
    require_known_format(params.get("metadataPrefix"))
    if not identifier:
        raise OAIPMHRequestError(BAD_ARGUMENT, "identifier is required")
    repo_id = repository_identifier(base_url)
    channel, number = parse_identifier(repo_id, identifier)
    post = fetch_post(channel, number)
    get_record_el = ET.Element("GetRecord")
    get_record_el.append(record_element(repo_id, channel, post))
    return get_record_el


def list_sets() -> ET.Element:
    channels = list(utils.get_channels_on_this_node())
    if not channels:
        raise OAIPMHRequestError(NO_SET_HIERARCHY, "This node has no channel")
    sets_el = ET.Element("ListSets")
    for slug, description, _plugin in channels:
        set_el = ET.SubElement(sets_el, "set")
        ET.SubElement(set_el, "setSpec").text = slug
        ET.SubElement(set_el, "setName").text = description
    return sets_el


def in_range(
    date: datetime | None, from_date: datetime | None, until_date: datetime | None
) -> bool:
    if date is None:
        return False
    date = to_utc(date)
    if from_date and date < from_date:
        return False
    return not (until_date and date > until_date)


def channel_posts(set_spec: str | None) -> Iterator[tuple[str, Post]]:
    """Every readable post of `set_spec`, or of every channel without one.

    An unknown `set_spec` simply yields nothing (INN has no such group, like any
    channel that is gone), which `list_records` turns into `noRecordsMatch`: OAI-PMH
    2.0 has no separate error for "no such set".
    """
    slugs = (
        [set_spec]
        if set_spec
        else [slug for slug, _d, _p in utils.get_channels_on_this_node()]
    )
    for slug in slugs:
        for post in utils.readable_posts(slug):
            yield slug, post


def list_records(
    base_url: str, params: Mapping[str, str], *, headers_only: bool
) -> ET.Element:
    if params.get("resumptionToken"):
        raise OAIPMHRequestError(
            BAD_RESUMPTION_TOKEN,
            "This node answers in a single page and issues no resumptionToken yet",
        )
    require_known_format(params.get("metadataPrefix"))
    from_date = parse_oai_date(params.get("from"))
    until_date = parse_oai_date(params.get("until"))
    repo_id = repository_identifier(base_url)
    matches = [
        (slug, post)
        for slug, post in channel_posts(params.get("set"))
        if in_range(post.date, from_date, until_date)
    ]
    if not matches:
        raise OAIPMHRequestError(NO_RECORDS_MATCH, "No records match the request")
    matches.sort(key=lambda pair: to_utc(pair[1].date))
    list_el = ET.Element("ListIdentifiers" if headers_only else "ListRecords")
    for slug, post in matches:
        element = (
            header_element(repo_id, slug, post)
            if headers_only
            else record_element(repo_id, slug, post)
        )
        list_el.append(element)
    return list_el


def dispatch(base_url: str, params: Mapping[str, str]) -> ET.Element:
    verb = params.get("verb")
    if verb not in KNOWN_VERBS:
        label = f"{verb!r}" if verb else "none"
        raise OAIPMHRequestError(BAD_VERB, f"Unknown verb: {label}")
    if verb == "Identify":
        return identify(base_url)
    if verb == "ListMetadataFormats":
        return list_metadata_formats(base_url, params)
    if verb == "GetRecord":
        return get_record(base_url, params)
    if verb == "ListSets":
        return list_sets()
    return list_records(base_url, params, headers_only=verb == "ListIdentifiers")


REQUEST_ARGUMENTS = (
    "identifier",
    "metadataPrefix",
    "set",
    "from",
    "until",
    "resumptionToken",
)


def request_element(base_url: str, params: Mapping[str, str]) -> ET.Element:
    """`<request>`: the verb and arguments only when the verb itself is one of
    the six OAI-PMH verbs, per the spec's rule for what an error response still
    echoes back. Simplification: unlike the spec, this also echoes an argument
    whose value turned out bad (for example a `metadataPrefix` this node cannot
    disseminate), not only the ones the request got right.
    """
    element = ET.Element("request")
    element.text = base_url
    if (verb := params.get("verb")) in KNOWN_VERBS:
        element.set("verb", verb)
        for name in REQUEST_ARGUMENTS:
            if name in params:
                element.set(name, params[name])
    return element


def build_response(base_url: str, params: Mapping[str, str]) -> bytes:
    """The full OAI-PMH XML answer for one request.

    Never raises: a request this responder cannot answer becomes an `<error>`
    element in an otherwise normal, HTTP 200 answer, exactly as the spec
    requires -- the same shape `server/oai_pmh.py`'s `_parse()` already expects.
    """
    root = ET.Element("OAI-PMH", {"xmlns": OAI_NS})
    ET.SubElement(root, "responseDate").text = datestamp(datetime.now(tz=UTC))
    try:
        body = dispatch(base_url, params)
    except OAIPMHRequestError as error:
        body = ET.Element("error", {"code": error.code})
        body.text = error.message
    root.append(request_element(base_url, params))
    root.append(body)
    return ET.tostring(root, encoding="UTF-8", xml_declaration=True)
