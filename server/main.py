import asyncio
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Annotated

import httpx2
import nntp
import psycopg
from fastapi import Depends, FastAPI, HTTPException, Path, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from jinja2 import Environment, FileSystemLoader
from psycopg_pool import AsyncConnectionPool, PoolTimeout
from pydantic import ValidationError

from server import card_mapping, db, ome_node, subscriptions
from server.helpers import MocAPI
from server.plugins.ome_plugin import (
    CardAlreadySavedError,
    CMSUnreachableError,
    ItemNotFoundError,
    NotAnItemLinkError,
    OMEPlugin,
    SavedItem,
    can_map,
    can_save,
)
from server.schemas import (
    NEWSGROUP_NAME,
    NEWSGROUP_NAME_MAX_LENGTH,
    AlreadySavedResponse,
    Attachment,
    BrowseResponse,
    Card,
    CardRef,
    Channel,
    ChannelResourcesResponse,
    ChannelSummaryResponse,
    ErrorResponse,
    ExploreSummary,
    MiniMetadata,
    Post,
    ResourceDetailData,
    ResourcePageData,
    ResourcePageResponse,
    SaveResponse,
    SearchParams,
    SubscriptionState,
)
from server.subscriptions import Subscription
from server.utils import (
    browse_results,
    card_of,
    explore_summary,
    get_channel_resources,
    get_channel_summary,
    post_to_page,
    saved_resources,
    search_resources,
    subscribed_collections,
    subscribed_resources,
)

unused = httpx2


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Open the node database at start and close it at stop."""
    url = db.database_url()
    if not url:
        print("No OME_DATABASE_URL: the node runs without its database", flush=True)
        app.state.db = None
        yield
        return
    await asyncio.to_thread(db.prepare, url)
    app.state.db = await db.open_pool(url)
    try:
        yield
    finally:
        await app.state.db.close()
        # No closed pool left behind for the routes (node_db) of a next start.
        app.state.db = None


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/channels", response_class=HTMLResponse)
async def show_channels(request: Request) -> HTMLResponse:
    channels = ome_node.channels()
    channel_list = [ome_node.channel_summary(channel.name) for channel in channels]
    return templates.TemplateResponse(
        request,
        "channels.html",
        {"channels": channel_list},
    )


@app.get("/channel/{channel_name:str}")
async def show_channel_details(request: Request, channel_name: str) -> HTMLResponse:
    summary = ome_node.channel_summary(channel_name)
    posts = list(ome_node.get_last_n_posts(channel_name, 10))
    return templates.TemplateResponse(
        request,
        "channel_details.html",
        {"channel_summary": summary, "posts": posts},
    )


@app.get("/api/list")
async def main() -> list[Channel]:
    print("Getting list of channels", flush=True)
    print(f"{tuple(ome_node.channels())=}", flush=True)
    return list(ome_node.channels())


ChannelInPath = Annotated[
    str, Path(pattern=NEWSGROUP_NAME, max_length=NEWSGROUP_NAME_MAX_LENGTH)
]
CHANNEL_RESPONSES = {
    404: {
        "model": ErrorResponse,
        "description": "No group with this name on INN",
        "content": {
            "application/json": {
                "example": {"detail": "Channel ome.does-not-exist not found"}
            }
        },
    },
}


def channel_not_found(channel: str) -> HTTPException:
    return HTTPException(404, detail=f"Channel {channel} not found")


@app.get("/api/channel/{name}", responses=CHANNEL_RESPONSES)
async def get_channel_synopsis(name: ChannelInPath) -> ChannelSummaryResponse:
    try:
        return get_channel_summary(name)
    except ome_node.ChannelNotFoundError as error:
        raise channel_not_found(name) from error


@app.get("/api/channel/{name}/cards")
async def get_channel_cards(
    name: str, page: int = 1, page_size: int = 10
) -> list[Card]:
    """
    http://localhost:5001/api/channel/ome.eric/cards?page=2&page_size=25
    """
    start = (page - 1) * page_size + 1
    end = start + page_size - 1
    return ome_node.channel_cards(name, start, end)


def node_db(request: Request) -> AsyncConnectionPool | None:
    """The pool of the node database, or None when the node runs without one."""
    return getattr(request.app.state, "db", None)


NO_DATABASE = "This node runs without a database"
SUBSCRIBE_RESPONSES = {
    **CHANNEL_RESPONSES,
    503: {
        "model": ErrorResponse,
        "description": "The node runs without a database (no DATABASE_URL)",
        "content": {"application/json": {"example": {"detail": NO_DATABASE}}},
    },
}


async def read_subscriptions(
    pool: AsyncConnectionPool,
) -> list[Subscription]:
    async with pool.connection() as conn:
        return await subscriptions.all_subscriptions(conn)


async def subscribed_channels(pool: AsyncConnectionPool | None) -> frozenset[str]:
    """The channels to mark as subscribed on Explore.

    Explore also lists every channel, so a node without a database, or with a
    database that does not answer, shows no channel as subscribed instead of failing.
    """
    if pool is None:
        return frozenset()
    try:
        found = await read_subscriptions(pool)
    except (psycopg.OperationalError, PoolTimeout) as error:
        print(f"Explore shows no subscriptions: {error}", flush=True)
        return frozenset()
    return frozenset(subscription.channel for subscription in found)


def require_db(pool: AsyncConnectionPool | None) -> AsyncConnectionPool:
    """The pool, or 503 for a route that cannot work without the node database."""
    if pool is None:
        raise HTTPException(503, detail=NO_DATABASE)
    return pool


@app.post("/api/publish_url")
async def create_post(
    meta: MiniMetadata,
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
) -> bool:
    """Publish an item of this library's CMS to the network.

    With a database, the node remembers which CMS item the new article belongs to
    (#228). Publishing the same item again refers to its newest article, so the
    new one lands in the same thread.
    """
    plugin = ome_node.plugin
    mapped = pool is not None and can_map(plugin)
    # The calls block (HTTP to the CMS, NNTP to INN): keep them off the event loop.
    # Ask the CMS everything before posting, so a failure leaves no article behind.
    try:
        metadata = await asyncio.to_thread(plugin.make_metadata_card_from_url, meta.url)
        item = (
            await asyncio.to_thread(plugin.cms_item_from_url, meta.url)
            if mapped
            else None
        )
    except ItemNotFoundError as error:
        raise HTTPException(404, detail=str(error)) from error
    except NotAnItemLinkError as error:
        raise HTTPException(400, detail=str(error)) from error
    except CMSUnreachableError as error:
        raise HTTPException(502, detail="The CMS is unreachable") from error
    # TODO(anooparyal): create a more generic version of the metadata and add that
    # to the list of attachments
    post = Post(
        id=None,
        channels=plugin.newsgroups.keys(),
        admin_contact=plugin.librarian_contact,
        subject=metadata.title,
        body=plugin.summarize(metadata),
        attachments=[
            Attachment(
                mime_subtype="json",
                filename="metadata.json",
                data=metadata.model_dump_json(),
            )
        ],  # add the other generic metadata here
        date=datetime.now(tz=UTC),
    )
    references = ""
    if item is not None and pool is not None:
        async with pool.connection() as conn:
            if earlier := await card_mapping.by_cms_id(conn, item.cms_id):
                references = earlier.message_id
    sent = await asyncio.to_thread(ome_node.create_post, post, references)
    print(f"Sent: {sent}")
    # pynntp returns the Message-ID (or True); a failed post raises instead.
    if item is not None and pool is not None and isinstance(sent, str):
        channel = next(iter(plugin.newsgroups), "")
        async with pool.connection() as conn:
            await card_mapping.remember(conn, sent, item, channel, "published")
    return bool(sent)


@app.post("/api/channel/{name}/import")
async def import_post(name: str, card: CardRef) -> bool:
    return ome_node.import_post(name, card.id)


def current_plugin() -> OMEPlugin:
    """The plugin of this node. Later a middleware picks it per library (ADR 0011)."""
    return ome_node.plugin


EXAMPLE_SAVED_ITEM = {
    "cms_id": "6bb452d9-d7e5-4f34-a534-630dbb6d4d31",
    "cms_url": "https://repo.example.org/items/6bb452d9-d7e5-4f34-a534-630dbb6d4d31",
}
SAVE_RESPONSES = {
    404: {
        "model": ErrorResponse,
        "description": "No card with this number in the channel",
        "content": {
            "application/json": {
                "example": {"detail": "Card 7 not found in ome.dspace"}
            }
        },
    },
    409: {
        "model": AlreadySavedResponse,
        "description": "The CMS already has this card, links to the existing item",
        "content": {"application/json": {"example": {"detail": EXAMPLE_SAVED_ITEM}}},
    },
    422: {
        "description": (
            "The body has no card number, or this node cannot read the article or"
            " the card's metadata.json"
        ),
        "content": {
            "application/json": {
                "example": {"detail": "This card cannot be read by this node"}
            }
        },
    },
    501: {
        "model": ErrorResponse,
        "description": "The plugin of this node cannot save",
        "content": {
            "application/json": {"example": {"detail": "This plugin cannot save cards"}}
        },
    },
    502: {
        "model": ErrorResponse,
        "description": "The CMS did not answer",
        "content": {
            "application/json": {"example": {"detail": "The CMS is unreachable"}}
        },
    },
}


async def post_to_save(name: str, card_id: int) -> Post:
    try:
        return await asyncio.to_thread(ome_node.get_post, name, card_id)
    except nntp.NNTPTemporaryError as error:
        if not ome_node.is_missing(error):
            raise
        raise HTTPException(
            404, detail=f"Card {card_id} not found in {name}"
        ) from error
    except ValidationError as error:  # an article from a peer this node cannot read
        raise HTTPException(
            422, detail="This card cannot be read by this node"
        ) from error


async def known_item(
    pool: AsyncConnectionPool | None, message_id: str
) -> SavedItem | None:
    if pool is None or not message_id:
        return None
    try:
        async with pool.connection() as conn:
            known = await card_mapping.by_message_id(conn, message_id)
    except (psycopg.OperationalError, PoolTimeout) as error:
        print(
            f"Save asks the CMS only, the database does not answer: {error}", flush=True
        )
        return None
    return (
        None if known is None else SavedItem(cms_id=known.cms_id, cms_url=known.cms_url)
    )


async def remember_saved(
    pool: AsyncConnectionPool | None, message_id: str, item: SavedItem, channel: str
) -> None:
    if pool is None or not message_id:
        return
    try:
        async with pool.connection() as conn:
            await card_mapping.remember(conn, message_id, item, channel, "saved")
    except (psycopg.OperationalError, PoolTimeout) as error:
        print(
            f"Saved {message_id} as {item.cms_id}, but could not note it: {error}",
            flush=True,
        )


@app.post("/api/channel/{name}/save", responses=SAVE_RESPONSES)
async def save_card(
    name: str,
    card: CardRef,
    plugin: Annotated[OMEPlugin, Depends(current_plugin)],
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
) -> SaveResponse:
    """Save a card from the network into this library's CMS.

    The NNTP client and the plugin are synchronous, so both run in a thread:
    saving may take seconds, and the event loop keeps serving other requests.
    The route answers 409 with the existing item when the node's mapping table
    knows the card (saved before, or published by this node), or when the
    plugin finds it in the CMS. Both a save and an item the CMS already had are
    noted in the table, so the card shows as saved on every list. When the
    database does not answer, the CMS alone decides and the save still works.
    """
    if not can_save(plugin):
        raise HTTPException(501, detail="This plugin cannot save cards")
    post = await post_to_save(name, card.id)
    known = await known_item(pool, post.message_id)
    if known is not None:
        raise HTTPException(409, detail=known.model_dump())
    try:
        card = card_of(post)
    except ValidationError as error:
        raise HTTPException(
            422, detail="This card cannot be read by this node"
        ) from error
    try:
        saved = await asyncio.to_thread(plugin.save_resource, card, post.message_id)
    except CardAlreadySavedError as error:
        await remember_saved(pool, post.message_id, error.existing, name)
        raise HTTPException(409, detail=error.existing.model_dump()) from error
    except CMSUnreachableError as error:
        raise HTTPException(502, detail="The CMS is unreachable") from error
    await remember_saved(pool, post.message_id, saved, name)
    return SaveResponse(**saved.model_dump())


@app.get("/api/imls/v2/collections/browse/")
async def browse(
    sortby: str = "timestamp", per_page: Annotated[int, Query(ge=1, le=100)] = 10
) -> BrowseResponse:
    return browse_results(sortby, per_page)


@app.get("/api/imls/v2/explore-oer-exchange/")
async def explore_oer_exchange(
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
) -> ExploreSummary:
    subscribed = await subscribed_channels(pool)
    return await asyncio.to_thread(explore_summary, subscribed)


@app.get("/api/imls/v2/collections/subscribed")
async def subscribed(
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
    page: Annotated[int, Query(ge=1)] = 1,
    per_page: Annotated[int, Query(ge=1, le=100)] = 9,
    search: Annotated[str, Query(alias="f.search", max_length=200)] = "",
    tenant: Annotated[list[str] | None, Query()] = None,
) -> BrowseResponse:
    """The channels this library subscribes to, for "Subscribed Content" (#356)."""
    found = await read_subscriptions(require_db(pool))
    # Asks INN for the number of articles of each channel on the page
    return await asyncio.to_thread(
        subscribed_collections,
        found,
        page=page,
        per_page=per_page,
        search=search,
        channels=tenant,
    )


@app.post(
    "/api/imls/v2/collections/{channel}/{_id}/subscribe",
    responses=SUBSCRIBE_RESPONSES,
)
async def subscribe(
    channel: ChannelInPath,
    _id: int,
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
) -> SubscriptionState:
    """Subscribe this library to a channel of the network (#356).

    `_id` is in the path because the frontend sends it; a channel is enough.
    """
    pool = require_db(pool)
    try:
        await asyncio.to_thread(ome_node.channel_summary, channel)
    except ome_node.ChannelNotFoundError as error:
        raise channel_not_found(channel) from error
    async with pool.connection() as conn:
        subscription = await subscriptions.subscribe(conn, channel)
    return SubscriptionState(channel=channel, subscribed=True, since=subscription.since)


@app.post(
    "/api/imls/v2/collections/{channel}/{_id}/unsubscribe",
    responses={503: SUBSCRIBE_RESPONSES[503]},
)
async def unsubscribe(
    channel: ChannelInPath,
    _id: int,
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
) -> SubscriptionState:
    """Stop the subscription to a channel (#356). Also fine when there was none,
    so a second click or a channel that is gone from INN gives no error."""
    pool = require_db(pool)
    async with pool.connection() as conn:
        await subscriptions.unsubscribe(conn, channel)
    return SubscriptionState(channel=channel, subscribed=False, since=None)


@app.get("/api/imls/v2/collections/{channel}/{_id}", responses=CHANNEL_RESPONSES)
async def channel_summary(
    channel: ChannelInPath,
    _id: int,
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
) -> ChannelSummaryResponse:
    try:
        summary = get_channel_summary(channel)
    except ome_node.ChannelNotFoundError as error:
        raise channel_not_found(channel) from error
    if pool is not None:  # without a database, nothing is subscribed
        async with pool.connection() as conn:
            found = await subscriptions.find(conn, channel)
        summary.collection.subscribed = found is not None
    return summary


@app.get(
    "/api/imls/v2/collections/{channel}/{_id}/resources", responses=CHANNEL_RESPONSES
)
async def get_channel(channel: ChannelInPath, _id: int) -> ChannelResourcesResponse:
    try:
        return get_channel_resources(channel)
    except ome_node.ChannelNotFoundError as error:
        raise channel_not_found(channel) from error


async def mark_saved_cards(
    pool: AsyncConnectionPool | None,
    cards: Sequence[ResourceDetailData | ResourcePageData],
) -> None:
    """Leave savedUrl empty when the node database is missing or does not answer,
    so that a list still loads. Save then still finds a saved card in the CMS.
    """
    message_ids = [card.messageId for card in cards if card.messageId]
    if pool is None or not message_ids:
        return
    try:
        async with pool.connection() as conn:
            urls = await card_mapping.saved_urls(conn, message_ids)
    except (psycopg.OperationalError, PoolTimeout) as error:
        print(f"Cards show as not saved: {error}", flush=True)
        return
    for card in cards:
        card.savedUrl = urls.get(card.messageId)


@app.get("/api/imls/v2/resources/", responses=CHANNEL_RESPONSES)
async def get_resources(
    params: Annotated[SearchParams, Query()],
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
) -> ChannelResourcesResponse:
    if params.tenant:
        try:
            found = await asyncio.to_thread(get_channel_resources, params.tenant)
        except ome_node.ChannelNotFoundError as error:
            raise channel_not_found(params.tenant) from error
    else:
        found = await asyncio.to_thread(search_resources, params)
    await mark_saved_cards(pool, found.resources.items)
    return found


@app.get(
    "/api/imls/v2/resources/subscribed",
    responses={503: SUBSCRIBE_RESPONSES[503]},
)
async def resources_of_subscriptions(
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
    page: Annotated[int, Query(ge=1)] = 1,
    per_page: Annotated[int, Query(ge=1, le=100)] = 10,
) -> ChannelResourcesResponse:
    """The newest cards of the channels this library subscribes to.

    It never writes into the CMS: a card goes there only when the librarian saves it.
    """
    found = await read_subscriptions(require_db(pool))
    resources = await asyncio.to_thread(
        subscribed_resources, found, page=page, per_page=per_page
    )
    await mark_saved_cards(pool, resources.resources.items)
    return resources


@app.get("/api/imls/v2/resources/saved", responses={503: SUBSCRIBE_RESPONSES[503]})
async def resources_saved(
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
    page: Annotated[int, Query(ge=1)] = 1,
    per_page: Annotated[int, Query(ge=1, le=100)] = 10,
) -> ChannelResourcesResponse:
    """The cards this library saved into its CMS, the newest save first."""
    async with require_db(pool).connection() as conn:
        saved = await card_mapping.all_saved(conn)
    resources = await asyncio.to_thread(
        saved_resources,
        [row.message_id for row in saved],
        page=page,
        per_page=per_page,
    )
    urls = {row.message_id: row.cms_url for row in saved}
    for card in resources.resources.items:
        card.savedUrl = urls.get(card.messageId)
    return resources


@app.get(
    "/api/imls/v2/resources/{channel}/materials/{article}",
    responses={
        404: {"model": ErrorResponse, "description": "No such card"},
        422: {
            "description": "The article is not a number, or this node cannot read it",
            "content": {
                "application/json": {
                    "example": {"detail": "This card cannot be read by this node"}
                }
            },
        },
    },
)
async def get_resource(
    channel: str,
    article: int,
    pool: Annotated[AsyncConnectionPool | None, Depends(node_db)],
) -> ResourcePageResponse:
    """One card for the resource page, with its channel for the save button."""
    try:
        post = await asyncio.to_thread(ome_node.get_post, channel, article)
    except nntp.NNTPTemporaryError as error:
        if not ome_node.is_missing(error):
            raise
        raise HTTPException(
            404, detail=f"Card {article} not found in {channel}"
        ) from error
    except ValidationError as error:  # an article from a peer this node cannot read
        raise HTTPException(
            422, detail="This card cannot be read by this node"
        ) from error
    page = post_to_page(post)
    await mark_saved_cards(pool, [page.resource])
    return page


app.mount(
    "/api/imls/",
    MocAPI(directory="static/api/imls/", html=True),
    name="Mock API",
)
app.mount("/", StaticFiles(directory="static", html=True), name="static")
jinja_env = Environment(loader=FileSystemLoader("templates"), autoescape=True)
templates = Jinja2Templates(env=jinja_env)
