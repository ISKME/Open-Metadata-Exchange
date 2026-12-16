import math
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from operator import attrgetter

from pydantic import ValidationError

from server.get_ome_plugins import get_ome_plugins
from server.ome_node import (
    ChannelNotFoundError,
    channel_summary,
    get_all_posts,
    get_last_n_posts,
)
from server.ome_node import channels as channels_on_inn
from server.ome_node import plugin as site_plugin
from server.plugins.ome_plugin import EducationResource, OMEPlugin
from server.schemas import (
    BrowseResponse,
    ChannelResourcesResponse,
    ChannelSummaryData,
    ChannelSummaryResponse,
    ClientInfo,
    CollectionDetails,
    Collections,
    ExploreSection,
    ExploreSummary,
    Filter,
    FilterItem,
    PaginationOptions,
    Post,
    ResourceDetailData,
    ResourcePageData,
    ResourcePageResponse,
    ResourceSummaryData,
    ResponseCode,
    ResponseCodeExtended,
    SearchParams,
    SearchSort,
    SortOption,
    UserInfo,
)
from server.subscriptions import Subscription

sort_options = [
    SortOption(name="Relevance", slug="search"),
    SortOption(name="Title", slug="title"),
    SortOption(name="Title (DESC)", slug="-title"),
    SortOption(name="Most Popular", slug="visits"),
    SortOption(name="Date Updated", slug="timestamp"),
]


def get_channels() -> Iterable[tuple[str, str, OMEPlugin]]:
    for plugin in get_ome_plugins():
        for slug, description in plugin.newsgroups.items():
            yield slug, description, plugin


OME_GROUP_PREFIX = "ome."


def known_channels() -> dict[str, tuple[str, OMEPlugin]]:
    """The channels the loaded plugins declare, by slug, with description and plugin."""
    return {slug: (description, p) for slug, description, p in get_channels()}


def get_channels_on_this_node() -> Iterable[tuple[str, str, OMEPlugin | None]]:
    """The `ome.*` groups that INN carries, with the plugin that declares each.

    The channels come from INN, not from the loaded plugins (ADR 0012 §2), so the
    channel of another library shows once its group exists on this node. It has no
    plugin here: its description is its newsgroup name and the plugin is None,
    until ADR 0012 §3 decides how its name and logo arrive (#310). A plugin group
    that is missing on this node is not listed, so it does not break Explore and
    Browse for all the others.
    """
    known = known_channels()
    for channel in channels_on_inn():
        if channel.name.startswith(OME_GROUP_PREFIX):
            description, plugin = known.get(channel.name, (channel.name, None))
            yield channel.name, description, plugin


def get_channels_filters() -> Iterable[FilterItem]:
    for slug, description, plugin in get_channels_on_this_node():
        yield FilterItem(
            name=description,
            slug=slug,
            isSelected=False,
            numResources=channel_summary(slug).estimated_total_articles,
            level=0,
            icons=[plugin.logo] if plugin else [],
        )


def get_latest_articles(num: int) -> list[Post]:
    """The `num` newest articles of all channels on this node, newest first."""
    articles = []
    for slug, _description, _plugin in get_channels_on_this_node():
        posts = get_last_n_posts(slug, num)
        articles.extend(posts)
    newest_first = sorted(articles, key=attrgetter("date"), reverse=True)
    return newest_first[:num]


CHANNEL_SUBJECT_DEPTH = 10


def subject_counts(posts: Iterable[Post]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for post in posts:
        for subject in subjects_of(post):
            counts[subject] = counts.get(subject, 0) + 1
    return counts


def most_common_subjects(counts: dict[str, int]) -> list[str]:
    return sorted(counts, key=lambda subject: (-counts[subject], subject.casefold()))


def get_active_channels(
    num: int = -1, subscribed: frozenset[str] = frozenset()
) -> list[ChannelSummaryData]:
    """The `num` most recently active channels on this node, or all with -1."""
    channels = []
    for slug, description, plugin in get_channels_on_this_node():
        summary = channel_summary(slug)
        posts = list(get_last_n_posts(slug, CHANNEL_SUBJECT_DEPTH))
        latest_post = posts[0] if posts else None
        channel = ChannelSummaryData(
            id=0,
            name=description,
            slug=slug,
            educationLevels=[],
            logo=plugin.logo if plugin else None,
            library=plugin.site_name if plugin else "",
            subjects=most_common_subjects(subject_counts(posts)),
            subscribed=slug in subscribed,
            numCollections=summary.estimated_total_articles,
            lastModified=latest_post.date
            if latest_post
            else datetime.now(tz=UTC) - timedelta(days=365),
        )
        channels.append(channel)
    newest_first = sorted(channels, key=attrgetter("lastModified"), reverse=True)
    if num == -1:
        return newest_first
    return newest_first[:num]


def explore_summary(subscribed: frozenset[str] = frozenset()) -> ExploreSummary:
    plugin = site_plugin
    resources = ExploreSection(type="Collections", name="All shared resources", data=[])
    channels = ExploreSection(type="Microsites", name="By Channels", data=[])

    channels.data.extend(get_active_channels(subscribed=subscribed))

    return ExploreSummary(
        clientInfo=ClientInfo(
            name=plugin.site_name, slug=next(iter(list(plugin.newsgroups.keys())))
        ),
        response=ResponseCode(code=200, message="Successful Operation"),
        sections=[resources, channels],
        userInfo=UserInfo(
            email=plugin.librarian_contact,
            isAuthenticated=True,
            name=f"{plugin.site_name} Librarian",
        ),
    )


def post_to_summary(post: Post) -> ResourceSummaryData:
    return ResourceSummaryData(
        id=post.id,
        name=post.subject,
        abstract=post.body,
        isShared=True,
        educationLevels=[],
        micrositeName=post.channels[0],
        micrositeSlug=post.channels[0],
        channel=post.channels[0],
        numAlerts=0,
        numResources=len(post.attachments),
        numSubscribers=0,
        subscribed=False,
        thumbnail="",
        updatedOn=post.date,
    )


def post_to_details(post: Post) -> ResourceDetailData:
    return ResourceDetailData(
        id=post.id,
        channel=post.channels[0],
        title=post.subject,
        abstract=post.body,
        source="Course Related Material",
        url=None,
        metadata=[],
        thumbnail=None,
        timestamp=post.date,
        updateDate=post.date,
        detailURL=f"/api/imls/v2/resources/{post.channels[0]}/materials/{post.id}",
        grade_sublevel=["High School"],
        accessibility=[],
        rating=0,
        ratings_number=0,
        site=post.channels[0],
        license="educational-use-permitted",
        license_cou_bucket="read-the-fine-print",
        license_types=["read-the-fine-print", "educational-use-permitted"],
        license_bucket_title="Read the Fine Print",
        visits=22,
        collections=post.channels,
        subjects=subjects_of(post),
        messageId=post.message_id,
    )


def browse_results(sortby: str = "timestamp", per_page: int = 10) -> BrowseResponse:
    plugin = site_plugin
    total_num_articles = 124
    plugin_by_slug = {slug: plugin for slug, _description, plugin in get_channels()}
    latest = [post_to_summary(x) for x in get_latest_articles(per_page)]
    for item in latest:
        # A group of another node has no plugin here
        channel_plugin = plugin_by_slug.get(item.micrositeSlug)
        item.thumbnail = channel_plugin.logo if channel_plugin else ""

    tenant_slug = next(iter(plugin.newsgroups.keys()))
    return BrowseResponse(
        collections=Collections(
            items=latest,
            filters=[
                Filter(name="Channel", keyword="channel", items=get_channels_filters())
            ],
            sortBy=sortby,
            sortByOptions=sort_options,
            pagination=PaginationOptions(
                count=total_num_articles,  # TODO(anooparyal): get the
                # total count of articles
                # available
                numPages=math.ceil(total_num_articles / per_page),
                page=1,
                perPage=per_page,
                perPageOptions=[10, 30, 50],
            ),
        ),
        response=ResponseCodeExtended(
            code=200,
            message="Successful operation",
            tenant=tenant_slug,
            request_schema=tenant_slug,
            all_tenants=True,
            shared_only=True,
        ),
        userInfo=UserInfo(
            email=plugin.librarian_contact, isAuthenticated=True, name=""
        ),
        clientInfo=ClientInfo(name=plugin.site_name, slug=tenant_slug),
    )


def get_channel_summary(
    channel_slug: str,
    _per_page: int = 3,
    _sortby: str = "timestamp",
    *,
    subscribed: bool = False,
) -> ChannelSummaryResponse:
    plugin = site_plugin
    plugin_by_slug = {slug: plugin for slug, _description, plugin in get_channels()}

    # Raises ChannelNotFoundError for a group that is not on INN
    channel_summary(channel_slug)
    # A group of another node has no plugin here: show its newsgroup name
    channel_plugin = plugin_by_slug.get(channel_slug)

    tenant_slug = next(iter(plugin.newsgroups.keys()))
    return ChannelSummaryResponse(
        collection=ResourceSummaryData(
            id=0,
            name="",
            abstract="",
            isShared=True,
            educationLevels=[
                "College / Upper Division",
                "Community College / Lower Division",
                "High School",
            ],
            micrositeName=channel_plugin.site_name if channel_plugin else channel_slug,
            micrositeSlug=channel_slug,
            channel=channel_slug,
            numAlerts=0,
            numResources=100,
            numSubscribers=0,
            subscribed=subscribed,
            thumbnail=channel_plugin.logo if channel_plugin else "",
            updatedOn=datetime.now(tz=UTC),
        ),
        response=ResponseCode(code=200, message="Successful operation"),
        userInfo=UserInfo(
            email=plugin.librarian_contact, isAuthenticated=True, name=""
        ),
        clientInfo=ClientInfo(name=plugin.site_name, slug=tenant_slug),
    )


def subscribed_collections(
    subscriptions: list[Subscription],
    *,
    page: int = 1,
    per_page: int = 9,
    search: str = "",
    channels: list[str] | None = None,
) -> BrowseResponse:
    """The subscribed channels as the "Subscribed Content" tab of My Library reads them.

    `search` keeps the channels whose name contains it, `channels` keeps only those
    channels (the `tenant` filter of the tab). A channel that is gone from INN
    shows with 0 resources, so the librarian can still unsubscribe.
    """
    plugin = site_plugin
    known = {slug: (description, p) for slug, description, p in get_channels()}
    plugin_by_slug = {slug: p for slug, (_description, p) in known.items()}

    def name_of(channel: str) -> str:
        # A channel of another node has no plugin here: show its newsgroup name
        return known[channel][0] if channel in known else channel

    kept = [
        subscription
        for subscription in subscriptions
        if (not channels or subscription.channel in channels)
        and search.casefold()
        in f"{subscription.channel} {name_of(subscription.channel)}".casefold()
    ]
    start = (page - 1) * per_page
    items = []
    for subscription in kept[start : start + per_page]:
        channel = subscription.channel
        channel_plugin = plugin_by_slug.get(channel)
        try:
            num_resources = channel_summary(channel).estimated_total_articles
        except ChannelNotFoundError:
            num_resources = 0
        items.append(
            ResourceSummaryData(
                id=0,
                name=name_of(channel),
                abstract="",
                isShared=True,
                educationLevels=[],
                micrositeName=channel_plugin.site_name if channel_plugin else channel,
                micrositeSlug=channel,
                channel=channel,
                numAlerts=0,
                numResources=num_resources,
                numSubscribers=0,
                subscribed=True,
                thumbnail=channel_plugin.logo if channel_plugin else "",
                updatedOn=subscription.since,
            )
        )

    tenant_slug = next(iter(plugin.newsgroups.keys()))
    return BrowseResponse(
        collections=Collections(
            items=items,
            filters=[],
            sortBy="timestamp",
            sortByOptions=sort_options,
            pagination=PaginationOptions(
                count=len(kept),
                numPages=math.ceil(len(kept) / per_page),
                page=page,
                perPage=per_page,
                perPageOptions=[9, 18, 36],
            ),
        ),
        response=ResponseCodeExtended(
            code=200,
            message="Successful operation",
            tenant=tenant_slug,
            request_schema=tenant_slug,
            all_tenants=True,
            shared_only=True,
        ),
        userInfo=UserInfo(
            email=plugin.librarian_contact, isAuthenticated=True, name=""
        ),
        clientInfo=ClientInfo(name=plugin.site_name, slug=tenant_slug),
    )


def get_channel_resources(
    channel_slug: str, per_page: int = 10, sortby: str = "timestamp"
) -> ChannelResourcesResponse:
    plugin = site_plugin
    total_num_articles = 124
    plugin_by_slug = {slug: plugin for slug, _description, plugin in get_channels()}
    latest = [post_to_details(x) for x in get_last_n_posts(channel_slug, per_page)]
    for item in latest:
        # A group of another node has no plugin here
        channel_plugin = plugin_by_slug.get(item.site)
        item.thumbnail = channel_plugin.logo if channel_plugin else ""

    tenant_slug = next(iter(plugin.newsgroups.keys()))
    return ChannelResourcesResponse(
        resources=CollectionDetails(
            items=latest,
            filters=[
                Filter(
                    name="Subject Area",
                    keyword="subject",
                    items=[
                        FilterItem(
                            name="Applied Science",
                            slug="applied-science",
                            isSelected=False,
                            numResources=10,
                            level=0,
                            icons=[],
                        ),
                        FilterItem(
                            name="Life Science",
                            slug="life-science",
                            isSelected=False,
                            numResources=10,
                            level=0,
                            icons=[],
                        ),
                    ],
                ),
                Filter(
                    name="Education Level",
                    keyword="education-level",
                    items=[
                        FilterItem(
                            name="High School",
                            slug="high-school",
                            isSelected=False,
                            numResources=11,
                            level=0,
                            icons=[],
                        ),
                        FilterItem(
                            name="College / Upper Division",
                            slug="college-upper-division",
                            isSelected=False,
                            numResources=12,
                            level=0,
                            icons=[],
                        ),
                    ],
                ),
            ],
            sortBy=sortby,
            sortByOptions=sort_options,
            pagination=PaginationOptions(
                count=total_num_articles,  # TODO(anooparyal): get the
                # total count of articles
                # available
                numPages=math.ceil(total_num_articles / per_page),
                page=1,
                perPage=per_page,
                perPageOptions=[3, 9, 30, 90],
            ),
        ),
        response=ResponseCode(code=200, message="Successful operation"),
        userInfo=UserInfo(
            email=plugin.librarian_contact, isAuthenticated=True, name=""
        ),
        clientInfo=ClientInfo(name=plugin.site_name, slug=tenant_slug),
    )


def dated(posts: Iterable[Post], channel: str) -> list[Post]:
    with_date = []
    for post in posts:
        if post.date:
            with_date.append(post)
        else:
            print(f"Skipping card {post.id} of {channel}: it has no date", flush=True)
    return with_date


def matches(post: Post, words: list[str]) -> bool:
    text = f"{post.subject} {post.body}".casefold()
    return all(word in text for word in words)


SORTS: dict[SearchSort, SortOption] = {
    "newest": SortOption(name="Newest first", slug="newest"),
    "oldest": SortOption(name="Oldest first", slug="oldest"),
    "title": SortOption(name="Title A to Z", slug="title"),
}
SUBJECT_FILTER = "subject"


def sorted_posts(posts: list[Post], sort: SearchSort) -> list[Post]:
    if sort == "title":
        return sorted(posts, key=lambda post: post.subject.casefold())
    return sorted(posts, key=attrgetter("date"), reverse=sort == "newest")


def subject_filter(posts: list[Post], selected_subjects: list[str]) -> list[FilterItem]:
    counts = subject_counts(posts)
    return [
        FilterItem(
            name=subject,
            slug=subject,
            isSelected=subject in selected_subjects,
            numResources=counts[subject],
            level=0,
            icons=[],
        )
        for subject in most_common_subjects(counts)
    ]


@dataclass(frozen=True)
class ResourcesPage:
    sort: SearchSort
    page: int
    per_page: int


def logo_of(plugin: OMEPlugin | None) -> str | None:
    return plugin.logo if plugin else None


def channel_filter_item(
    slug: str, description: str, plugin: OMEPlugin | None, count: int, *, selected: bool
) -> FilterItem:
    logo = logo_of(plugin)
    return FilterItem(
        name=description,
        slug=slug,
        isSelected=selected,
        numResources=count,
        level=0,
        icons=[logo] if logo else [],
    )


def resource_filters(
    channel_items: list[FilterItem], posts: list[Post], subjects: list[str]
) -> list[Filter]:
    return [
        Filter(name="Channel", keyword="channel", items=channel_items),
        Filter(
            name="Subject",
            keyword=SUBJECT_FILTER,
            items=subject_filter(posts, subjects),
        ),
    ]


def search_resources(params: SearchParams) -> ChannelResourcesResponse:
    subjects = params.subject
    selected_channels = params.channel
    words = params.query.casefold().split()
    found: dict[str, list[Post]] = {}
    logos: dict[str, str | None] = {}
    channel_items = []
    for slug, description, channel_plugin in get_channels_on_this_node():
        logos[slug] = logo_of(channel_plugin)
        matching = [p for p in dated(get_all_posts(slug), slug) if matches(p, words)]
        found[slug] = matching
        count = len([p for p in matching if has_any_subject(p, subjects)])
        channel_items.append(
            channel_filter_item(
                slug,
                description,
                channel_plugin,
                count,
                selected=slug in selected_channels,
            )
        )
    shown_channels = [
        slug for slug in found if not selected_channels or slug in selected_channels
    ]
    in_channels = [post for slug in shown_channels for post in found[slug]]
    shown = [post for post in in_channels if has_any_subject(post, subjects)]
    return resources_response(
        sorted_posts(shown, params.sort),
        ResourcesPage(sort=params.sort, page=params.page, per_page=params.per_page),
        logos,
        resource_filters(channel_items, in_channels, subjects),
    )


def readable_posts(channel: str) -> list[Post]:
    try:
        return dated(get_all_posts(channel), channel)
    except ChannelNotFoundError:
        print(f"Skipping channel {channel}: it is not on INN", flush=True)
        return []


def subscribed_resources(
    subscriptions: list[Subscription], *, page: int, per_page: int
) -> ChannelResourcesResponse:
    """The newest cards of the channels this library subscribes to.

    It shows the whole channel, not only the cards since the subscription, because
    a channel subscribed to a minute ago must already show its cards on Home. A
    channel that is gone from INN gives no cards but stays in the channel filter
    with 0. The own channel never shows.
    """
    own = set(site_plugin.newsgroups)
    known = known_channels()
    posts: list[Post] = []
    logos: dict[str, str | None] = {}
    channel_items = []
    for subscription in subscriptions:
        channel = subscription.channel
        if channel in own:
            continue
        description, channel_plugin = known.get(channel, (channel, None))
        logos[channel] = logo_of(channel_plugin)
        found = readable_posts(channel)
        posts.extend(found)
        channel_items.append(
            channel_filter_item(
                channel, description, channel_plugin, len(found), selected=False
            )
        )
    return resources_response(
        sorted_posts(posts, "newest"),
        ResourcesPage(sort="newest", page=page, per_page=per_page),
        logos,
        resource_filters(channel_items, posts, []),
    )


def saved_resources(
    saved: list[str], *, page: int, per_page: int
) -> ChannelResourcesResponse:
    """The cards of these Message-IDs on this node, in the order of `saved`.

    A saved card that is no longer on INN, or that this node cannot read, is left
    out of the list and counted in `notOnNode`, because its item is still in the CMS.
    """
    order = {message_id: index for index, message_id in enumerate(saved)}
    found: dict[str, Post] = {}
    logos: dict[str, str | None] = {}
    channel_items = []
    for slug, description, channel_plugin in get_channels_on_this_node():
        logos[slug] = logo_of(channel_plugin)
        in_channel = [p for p in readable_posts(slug) if p.message_id in order]
        found.update((post.message_id, post) for post in in_channel)
        if in_channel:
            channel_items.append(
                channel_filter_item(
                    slug, description, channel_plugin, len(in_channel), selected=False
                )
            )
    missing = [message_id for message_id in saved if message_id not in found]
    if missing:
        print(f"Saved cards not on this node: {', '.join(missing)}", flush=True)
    posts = sorted(found.values(), key=lambda post: order[post.message_id])
    answer = resources_response(
        posts,
        ResourcesPage(sort="newest", page=page, per_page=per_page),
        logos,
        resource_filters(channel_items, posts, []),
    )
    answer.resources.notOnNode = len(missing)
    return answer


def resources_response(
    posts: list[Post],
    shown: ResourcesPage,
    logos: dict[str, str | None],
    filters: list[Filter],
) -> ChannelResourcesResponse:
    """One page of `posts`, which are already filtered and sorted."""
    plugin = site_plugin
    first = (shown.page - 1) * shown.per_page
    items = [post_to_details(p) for p in posts[first : first + shown.per_page]]
    for item in items:
        item.thumbnail = logos.get(item.channel)
    return ChannelResourcesResponse(
        resources=CollectionDetails(
            items=items,
            filters=filters,
            sortBy=shown.sort,
            sortByOptions=list(SORTS.values()),
            pagination=PaginationOptions(
                count=len(posts),
                numPages=max(1, math.ceil(len(posts) / shown.per_page)),
                page=shown.page,
                perPage=shown.per_page,
                perPageOptions=[shown.per_page],
            ),
        ),
        response=ResponseCode(code=200, message="Successful operation"),
        userInfo=UserInfo(
            email=plugin.librarian_contact, isAuthenticated=True, name=""
        ),
        clientInfo=ClientInfo(
            name=plugin.site_name, slug=next(iter(plugin.newsgroups.keys()), "")
        ),
    )


def card_from_headers(post: Post) -> EducationResource:
    """What the article itself says, for a post without a readable card."""
    return EducationResource(title=post.subject, description=post.body or "")


def card_of(post: Post) -> EducationResource:
    """The card in the `metadata.json` attachment, or what the headers give.

    Strict on purpose: a `metadata.json` this version cannot read raises
    `ValidationError`, so the save route (#229) never stores a half-empty item.
    """
    for attachment in post.attachments:
        if attachment.filename == "metadata.json":
            return EducationResource.model_validate_json(attachment.data)
    return card_from_headers(post)


def subjects_of(post: Post) -> list[str]:
    try:
        # A tag twice on one card would count the card twice for that subject
        return list(dict.fromkeys(card_of(post).subject_tags))
    except ValidationError:
        print(f"Unreadable metadata.json in {post.channels[0]}/{post.id}", flush=True)
        return []


def has_any_subject(post: Post, subjects: list[str]) -> bool:
    return not subjects or not set(subjects).isdisjoint(subjects_of(post))


def post_to_page(post: Post) -> ResourcePageResponse:
    """The resource page of one card."""
    channel = post.channels[0]
    try:
        card = card_of(post)
    except ValidationError:
        # A card from another node that this version cannot read: still show it
        print(f"Unreadable metadata.json in {channel}/{post.id}", flush=True)
        card = card_from_headers(post)
    plugin_by_slug = {slug: plugin for slug, _description, plugin in get_channels()}
    channel_plugin = plugin_by_slug.get(channel)
    return ResourcePageResponse(
        clientInfo=ClientInfo(
            name=channel_plugin.site_name if channel_plugin else channel, slug=channel
        ),
        resource=ResourcePageData(
            id=post.id,
            channel=channel,
            title=card.title or post.subject,
            abstract=card.description,
            authors=card.authors,
            generalSubjects=card.subject_tags,
            collections_titles=[channel],
            # A card without a date would show "Jan 01 1970" on the page
            createDate=card.creation_date or post.date,
            updateDate=card.last_modified_date or post.date,
            license_title=card.spdx_license_expression,
            micrositeResourceURL=card.source_url,
            thumbnail=channel_plugin.logo if channel_plugin else "",
            messageId=post.message_id,
        ),
    )
