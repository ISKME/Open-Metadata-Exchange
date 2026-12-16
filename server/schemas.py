import json
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator

from server.plugins.ome_plugin import SavedItem

SPDX_LICENSES_JSON = Path(__file__).with_name("spdx_licenses.json")


@lru_cache(maxsize=1)
def _spdx_license_id_to_name_map() -> dict[str, str]:
    try:
        with SPDX_LICENSES_JSON.open(encoding="utf-8") as spdx_file:
            spdx_licenses = json.load(spdx_file)
    except FileNotFoundError as err:
        msg = f"SPDX license file not found: {SPDX_LICENSES_JSON}"
        raise RuntimeError(msg) from err
    except json.JSONDecodeError as err:
        msg = f"Invalid JSON in SPDX license file: {SPDX_LICENSES_JSON}"
        raise RuntimeError(msg) from err
    return {
        license_info["licenseId"]: license_info["name"]
        for license_info in spdx_licenses["licenses"]
    }


def spdx_id_to_full_name(spdx_license_id: str) -> str:
    """Return the full SPDX license name or raise ValueError for an invalid ID."""
    if full_name := _spdx_license_id_to_name_map().get(spdx_license_id):
        return full_name
    msg = f"Invalid SPDX license identifier: {spdx_license_id}"
    raise ValueError(msg)


def ensure_utf8(text: str) -> str:
    """Raise ValueError for a str that holds surrogates instead of text.

    pynntp decodes a raw 8bit header, such as a latin-1 Subject, with
    surrogateescape, and such a str cannot become JSON or HTML later.
    """
    try:
        text.encode()
    except UnicodeEncodeError as err:
        msg = "The text is not UTF-8"
        raise ValueError(msg) from err
    return text


Utf8Str = Annotated[str, AfterValidator(ensure_utf8)]


class Channel(BaseModel):
    name: str
    description: str


class ChannelSummary(BaseModel):
    name: str
    estimated_total_articles: int
    first_article: int
    last_article: int


class MiniMetadata(BaseModel):
    url: str


class Metadata(BaseModel):
    title: str
    url: str
    description: str
    subject: str
    author: str
    spdx_license: str
    alignment_tags: list[str]
    keywords: list[str]

    @field_validator("spdx_license")
    @classmethod
    def validate_spdx_license(cls, spdx_license: str) -> str:
        """Called by Pydantic; raise ValueError when spdx_license is not SPDX-valid."""
        try:
            spdx_id_to_full_name(spdx_license)
        except ValueError as err:
            msg = f"Invalid value for spdx_license: {spdx_license}"
            raise ValueError(msg) from err
        return spdx_license


class Card(BaseModel):
    number: int
    headers: dict
    subject: str
    body: Metadata | str


class NewsgroupPost(BaseModel):
    id: int
    channel: str
    headers: dict
    body: str


class Attachment(BaseModel):
    filename: str
    mime_subtype: str
    data: bytes  # this might need to be a binary type
    # and not str


class Post(BaseModel):
    id: int | None
    message_id: Utf8Str = ""
    channels: list[str]
    admin_contact: Utf8Str
    subject: Utf8Str
    body: str
    attachments: list[Attachment]
    date: datetime | None


class CardRef(BaseModel):
    id: int


#######


class SaveResponse(SavedItem):
    """200 of `POST /api/channel/{name}/save` (#227)."""

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "status": "saved",
                    "cms_id": "6bb452d9-d7e5-4f34-a534-630dbb6d4d31",
                    "cms_url": "https://repo.example.org/items/6bb452d9-d7e5-4f34-a534-630dbb6d4d31",
                }
            ]
        }
    )

    status: Literal["saved"] = "saved"


class ErrorResponse(BaseModel):
    detail: str


class SubscriptionState(BaseModel):
    """200 of subscribe and unsubscribe (#356): `since` is None when not subscribed."""

    channel: str
    subscribed: bool
    since: datetime | None


class AlreadySavedResponse(BaseModel):
    """409 of `POST /api/channel/{name}/save`: the CMS already has the card."""

    detail: SavedItem


#######


class ResourceSummaryData(BaseModel):
    id: int
    name: str
    abstract: str
    isShared: bool
    educationLevels: list[str]
    micrositeName: str
    micrositeSlug: str
    channel: str
    numAlerts: int
    numResources: int
    numSubscribers: int
    subscribed: bool
    thumbnail: str
    updatedOn: datetime


class ResourceDetailData(BaseModel):
    id: int
    channel: str
    title: str
    abstract: str
    source: str
    url: str | None
    metadata: list[str]
    thumbnail: str | None
    timestamp: datetime
    updateDate: datetime
    detailURL: str | None
    grade_sublevel: list[str]
    accessibility: list[str]
    rating: int
    ratings_number: int
    site: str
    license: str
    license_cou_bucket: str
    license_types: list[str]
    license_bucket_title: str
    visits: int
    collections: list[str]
    subjects: list[str] = []
    messageId: str
    savedUrl: str | None = Field(
        default=None,
        description=(
            "URL of the card's item in this library's CMS. Null when no librarian "
            "saved the card, or when the node database did not answer."
        ),
    )


class ChannelSummaryData(BaseModel):
    name: str
    slug: str
    educationLevels: list[str]
    logo: str | None
    library: str
    subjects: list[str] = Field(
        default=[],
        description=(
            "The subjects of the newest cards of the channel only, the most common "
            "first: older cards are not read."
        ),
    )
    numCollections: int
    lastModified: datetime
    subscribed: bool = False


class ExploreSection(BaseModel):
    type: str
    name: str
    data: list[ChannelSummaryData | ResourceSummaryData]


class ClientInfo(BaseModel):
    name: str
    slug: str


class ResourcePageData(BaseModel):
    id: int
    channel: str
    title: str
    abstract: str
    authors: list[str] = []
    generalSubjects: list[str] = []
    keywords_names: list[str] = []
    levels: list[str] = []
    languages: list[str] = []
    materialTypes: list[str] = []
    mediaFormats: list[str] = []
    collections_titles: list[str] = []
    createDate: datetime | None = None
    updateDate: datetime | None = None
    license_title: str = ""
    license_image: str = ""
    micrositeResourceURL: str = ""
    thumbnail: str = ""
    rating: int = 0
    visits: int = 0
    saves_count: int = 0
    downloads_count: int = 0
    history: list[str] = []
    messageId: str
    savedUrl: str | None = Field(
        default=None,
        description=(
            "URL of the card's item in this library's CMS. Null when no librarian "
            "saved the card, or when the node database did not answer."
        ),
    )


class ResourcePageResponse(BaseModel):
    """`GET /api/imls/v2/resources/{channel}/materials/{article}`."""

    clientInfo: ClientInfo
    resource: ResourcePageData


class ResponseCode(BaseModel):
    code: int
    message: str


class ResponseCodeExtended(ResponseCode):
    tenant: str
    request_schema: str
    all_tenants: bool
    shared_only: bool


class FilterItem(BaseModel):
    name: str
    slug: str
    isSelected: bool
    numResources: int
    level: int
    icons: list[str]


class Filter(BaseModel):
    name: str
    keyword: str
    items: list[FilterItem]


class UserInfo(BaseModel):
    email: str
    isAuthenticated: bool
    name: str


class SortOption(BaseModel):
    name: str
    slug: str


class PaginationOptions(BaseModel):
    count: int
    numPages: int
    page: int
    perPage: int
    perPageOptions: list[int]


class Collections(BaseModel):
    items: list[ResourceSummaryData]
    filters: list[Filter]
    sortBy: str
    sortByOptions: list[SortOption]
    pagination: PaginationOptions


class CollectionDetails(BaseModel):
    items: list[ResourceDetailData]
    filters: list[Filter]
    sortBy: str
    sortByOptions: list[SortOption]
    pagination: PaginationOptions
    notOnNode: int = Field(
        default=0,
        description=(
            "Saved cards that are no longer on this node. Their items are still in "
            "the CMS. Only the list of saved cards counts them."
        ),
    )


class ExploreSummary(BaseModel):
    sections: list[ExploreSection]
    response: ResponseCode
    userInfo: UserInfo
    clientInfo: ClientInfo


class BrowseResponse(BaseModel):
    collections: Collections
    response: ResponseCodeExtended
    userInfo: UserInfo
    clientInfo: ClientInfo


class ChannelSummaryResponse(BaseModel):
    collection: ResourceSummaryData
    response: ResponseCode
    userInfo: UserInfo
    clientInfo: ClientInfo


class ChannelResourcesResponse(BaseModel):
    resources: CollectionDetails
    response: ResponseCode
    userInfo: UserInfo
    clientInfo: ClientInfo


DEFAULT_PER_PAGE = 30
SearchSort = Literal["newest", "oldest", "title"]


# Dot-separated components of letters, digits, "+", "-" and "_" (RFC 5536 3.1.4)
NEWSGROUP_NAME = r"^[A-Za-z0-9+_-]+(\.[A-Za-z0-9+_-]+)*$"
# An NNTP argument is at most 497 octets (RFC 3977 3.1): INN answers 501 to more
NEWSGROUP_NAME_MAX_LENGTH = 497


class SearchParams(BaseModel):
    tenant: str | None = Field(
        None, pattern=NEWSGROUP_NAME, max_length=NEWSGROUP_NAME_MAX_LENGTH
    )
    query: str = Field("", alias="f.search")
    channel: list[str] = []
    subject: list[str] = []
    per_page: int = Field(DEFAULT_PER_PAGE, ge=1, le=100)
    page: int = Field(1, ge=1)
    sort: SearchSort = "newest"
