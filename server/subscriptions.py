"""
The channels this library subscribes to: the table ``subscriptions`` (#356).

A librarian subscribes to a channel of another library. The node keeps the
subscription in its own database, so it survives a restart, and remembers since
when: processing the new articles of a channel (#431) starts there. Every library
gets its own schema (ADR 0011 §4), so the table has no tenant column.
"""

from datetime import datetime

from psycopg import AsyncConnection
from psycopg.rows import class_row
from pydantic import BaseModel


class Subscription(BaseModel):
    """One row: a channel and since when this library subscribes to it."""

    channel: str
    since: datetime


async def subscribe(conn: AsyncConnection, channel: str) -> Subscription:
    """Subscribe to a channel. A channel subscribed to already keeps its `since`."""
    async with conn.cursor(row_factory=class_row(Subscription)) as cursor:
        # DO UPDATE instead of DO NOTHING, so the row also comes back when it was
        # there already. It sets nothing new: `since` stays.
        await cursor.execute(
            "INSERT INTO subscriptions (channel) VALUES (%s)"
            " ON CONFLICT (channel) DO UPDATE SET channel = EXCLUDED.channel"
            " RETURNING channel, since",
            [channel],
        )
        subscription = await cursor.fetchone()
    if subscription is None:  # RETURNING always gives the row
        msg = f"No subscription to {channel} after subscribing"
        raise RuntimeError(msg)
    return subscription


async def unsubscribe(conn: AsyncConnection, channel: str) -> bool:
    """Stop the subscription. False when there was none."""
    cursor = await conn.execute(
        "DELETE FROM subscriptions WHERE channel = %s", [channel]
    )
    return cursor.rowcount > 0


async def find(conn: AsyncConnection, channel: str) -> Subscription | None:
    """The subscription to a channel, or None."""
    async with conn.cursor(row_factory=class_row(Subscription)) as cursor:
        await cursor.execute(
            "SELECT channel, since FROM subscriptions WHERE channel = %s", [channel]
        )
        return await cursor.fetchone()


async def all_subscriptions(conn: AsyncConnection) -> list[Subscription]:
    """Every subscription, the newest first."""
    async with conn.cursor(row_factory=class_row(Subscription)) as cursor:
        await cursor.execute(
            "SELECT channel, since FROM subscriptions ORDER BY since DESC, channel"
        )
        return await cursor.fetchall()
