"""
Which CMS item belongs to which OME card: the table ``card_mapping`` (#228).

The OME ID is the Message-ID of the NNTP article (#221). The CMS ID is what the
plugin gives, for DSpace the item UUID (ADR 0011 §4). A row is written when this
node publishes an item and when a librarian saves a card, so a second publish or
save finds the item again, also after a restart. Only this table knows an item
that waits in the review workflow of the CMS (ADR 0011 §9).
"""

from datetime import datetime
from typing import Literal

from psycopg import AsyncConnection
from psycopg.rows import class_row

from server.plugins.ome_plugin import SavedItem

Source = Literal["published", "saved"]


class CardMapping(SavedItem):
    """One row: an OME card and the CMS item it belongs to."""

    message_id: str
    channel: str
    source: Source
    saved_at: datetime


async def remember(
    conn: AsyncConnection,
    message_id: str,
    item: SavedItem,
    channel: str,
    source: Source,
) -> None:
    """Store which CMS item an article belongs to. A known article keeps its row."""
    await conn.execute(
        "INSERT INTO card_mapping (message_id, cms_id, cms_url, channel, source)"
        " VALUES (%s, %s, %s, %s, %s) ON CONFLICT (message_id) DO NOTHING",
        [message_id, item.cms_id, item.cms_url, channel, source],
    )


async def by_message_id(conn: AsyncConnection, message_id: str) -> CardMapping | None:
    """The CMS item of an article, or None when this node does not know it."""
    async with conn.cursor(row_factory=class_row(CardMapping)) as cursor:
        await cursor.execute(
            "SELECT message_id, cms_id, cms_url, channel, source, saved_at"
            " FROM card_mapping WHERE message_id = %s",
            [message_id],
        )
        return await cursor.fetchone()


async def by_cms_id(conn: AsyncConnection, cms_id: str) -> CardMapping | None:
    """The newest article of a CMS item, or None when it was never published or saved.

    Publishing an item again adds an article to its thread, so the newest one is
    the one a next article refers to.
    """
    async with conn.cursor(row_factory=class_row(CardMapping)) as cursor:
        await cursor.execute(
            "SELECT message_id, cms_id, cms_url, channel, source, saved_at"
            " FROM card_mapping WHERE cms_id = %s"
            " ORDER BY saved_at DESC, message_id LIMIT 1",
            [cms_id],
        )
        return await cursor.fetchone()


async def saved_urls(conn: AsyncConnection, message_ids: list[str]) -> dict[str, str]:
    """Message-ID to CMS URL, only for cards a librarian saved."""
    async with conn.cursor() as cursor:
        await cursor.execute(
            "SELECT message_id, cms_url FROM card_mapping"
            " WHERE source = 'saved' AND message_id = ANY(%s)",
            [message_ids],
        )
        return dict(await cursor.fetchall())


async def all_saved(conn: AsyncConnection) -> list[CardMapping]:
    async with conn.cursor(row_factory=class_row(CardMapping)) as cursor:
        await cursor.execute(
            "SELECT message_id, cms_id, cms_url, channel, source, saved_at"
            " FROM card_mapping WHERE source = 'saved'"
            " ORDER BY saved_at DESC, message_id",
        )
        return await cursor.fetchall()
