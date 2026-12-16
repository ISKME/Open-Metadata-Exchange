#!/usr/bin/env -S uv run --script

# /// script
# requires-python = ">=3.9"
# dependencies = [
#     "pondpond",
#     "pydantic",
#     "pynntp",
#     "pondpond",
# ]
# ///

# PYTHONPATH="." server/ome_node.py

# import json
import os
import sys
from collections.abc import Iterator
from datetime import UTC, datetime
from email import message_from_string
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import dateparser
import nntp
from pydantic import ValidationError

from server.get_ome_plugins import get_newsgroups_from_plugins, load_plugin
from server.schemas import (
    Attachment,
    Channel,
    ChannelSummary,
    NewsgroupPost,
    Post,
)

from .connection_pool import ClientContextManager

DEFAULT_NEWSGROUP_NAMES: set[str] = {
    "control.cancel",
    "control.checkgroups",
    "control.newgroup",
    "control.rmgroup",
    "control",
    "junk",
    "local.general",
    "local.test",
}

NO_SUCH_GROUP = 411
NO_SUCH_ARTICLE = 423

plugin = load_plugin()


class ChannelNotFoundError(nntp.NNTPTemporaryError):
    """INN has no group with this name (411 No such group).

    A subclass of NNTPTemporaryError, so the routes that turn any 4xx of INN into
    a 404 keep their 404.
    """


def select_group(
    nntp_client: nntp.NNTPClient, channel: str
) -> tuple[int, int, int, str]:
    """Select the group on INN, or raise ChannelNotFoundError for a 411."""
    try:
        return nntp_client.group(channel)
    except nntp.NNTPTemporaryError as error:
        if error.code == NO_SUCH_GROUP:
            raise ChannelNotFoundError(error.code, error.message) from error
        raise


def channels() -> Iterator[Channel]:
    """Rename this function to channels() and remove this function below when
    https://github.com/greenbender/pynntp/issues/95 is fixed.
    """
    with ClientContextManager() as nntp_client:
        ome_newsgroups = get_newsgroups_from_plugins()
        for name, _low, _high, _status in sorted(nntp_client.list_active()):
            # if description := ome_newsgroups.get(name):
            yield Channel(name=name, description=ome_newsgroups.get(name, ""))


def channel_summary(channel_name: str) -> ChannelSummary:
    with ClientContextManager() as nntp_client:
        est_total, first, last, name = select_group(nntp_client, channel_name)
        return ChannelSummary(
            name=name,
            estimated_total_articles=est_total,
            first_article=first,
            last_article=last,
        )


def create_post(post: Post, references: str = "") -> str | bool:
    """Post an article. Returns its Message-ID, or True when INN's reply has none.

    `references` is the Message-ID of an earlier article about the same item, so
    the new article lands in the same thread (#228).
    """
    with ClientContextManager() as nntp_client:
        message = MIMEMultipart()
        message["Subject"] = post.subject
        message["From"] = post.admin_contact

        body_part = MIMEText(post.body)
        message.attach(body_part)

        for attachment in post.attachments:
            message.attach(
                MIMEApplication(
                    attachment.data,
                    _subtype=attachment.mime_subtype,
                    Name=attachment.filename,
                )
            )

        # it's important that it's serialized before we look at the
        # headers because the boundary that's referenced in the headers is
        # figured out when it's first serialized
        msg = message.as_string().split("\n\n", 1)[1]

        headers = dict(message._headers)  # noqa: SLF001
        headers["Newsgroups"] = ",".join(post.channels)
        if references:
            headers["References"] = references
        return nntp_client.post(headers=headers, body=msg)


def date_of(header: str | None) -> datetime:
    """The date of an article, in UTC when its Date header names no time zone.

    An article without a readable Date header gets the date of this server. A date
    without a time zone cannot be compared with the others, so a search that sorts
    by date would fail on it.
    """
    date = (dateparser.parse(header) if header else None) or datetime.now(tz=UTC)
    if date.tzinfo is None:
        return date.replace(tzinfo=UTC)
    return date


def from_post(post: NewsgroupPost) -> Post:
    headers = {str(key): value for key, value in post.headers.items()}
    header_str = "\n".join([f"{key}: {value}" for key, value in headers.items()])
    whole_str = f"{header_str}\n\n{post.body}"

    attachments = []
    body = None
    message = message_from_string(whole_str)

    if message.is_multipart():
        for part in message.walk():
            if not part.is_multipart():
                content_type = part.get_content_type()
                if content_type == "text/plain" and not body:
                    body = part.get_payload(decode=True)
                # TODO(anooparyal): need to handle it better here and
                # handle other mime-types
                elif content_type == "application/json":
                    content = part.get_payload(decode=True)
                    attachments.append(
                        Attachment(
                            filename=part.get_filename(),
                            mime_subtype="json",
                            data=content,
                        )
                    )
    else:
        body = message.get_payload(decode=True)
    date = date_of(headers.get("Date"))

    return Post(
        id=post.id,
        message_id=headers.get("Message-ID", ""),
        channels=[post.channel],
        admin_contact=headers.get("From", "missing"),
        subject=headers.get("Subject", "missing"),
        body=body,
        attachments=attachments,
        date=date,
    )


def get_post(channel: str, message_id: int) -> Post:
    with ClientContextManager() as nntp_client:
        select_group(nntp_client, channel)
        post_number, headers, body = nntp_client.article(message_id)
        return from_post(
            NewsgroupPost(id=post_number, channel=channel, headers=headers, body=body)
        )


def is_missing(error: nntp.NNTPTemporaryError) -> bool:
    return error.code in {NO_SUCH_ARTICLE, NO_SUCH_GROUP}


def get_last_n_posts(channel: str, num: int = 3) -> Iterator[Post]:
    """The newest `num` articles of a channel that this node can read, newest first.

    A number without an article (423, for example after a cancel) and an article
    that cannot be read are skipped, so one bad article does not break Explore,
    Browse and the channel page. It goes on down until it has `num` articles or
    reaches the first article of the group.
    """
    with ClientContextManager() as nntp_client:
        _est_total, first, last, _name = select_group(nntp_client, channel)
        found = 0
        for i in range(last, first - 1, -1):
            if found >= num:
                break
            try:
                post_number, headers, body = nntp_client.article(i)
            except nntp.NNTPTemporaryError as error:
                if error.code != NO_SUCH_ARTICLE:
                    raise
                print(f"Skipping {channel}/{i}: no such article", flush=True)
                continue
            try:
                post = from_post(
                    NewsgroupPost(
                        id=post_number, channel=channel, headers=headers, body=body
                    )
                )
            except ValidationError:
                print(f"Skipping {channel}/{i}: this node cannot read it", flush=True)
                continue
            found += 1
            yield post


def get_all_posts(channel: str) -> Iterator[Post]:
    return get_last_n_posts(channel, sys.maxsize)


if __name__ == "__main__":
    import os

    # Environment variable INN_SERVER_NAME is defined in the docker-compose.yml file.
    print(f"{os.getenv('INN_SERVER_NAME', 'localhost')=}")
    print("Getting list of channels")
    # nntp_client = get_client()  # TODO(@cclauss): Remove when fixed in pynntp
    # print(f"{nntp_client=}")
    print("Getting list of channels")
    print(f"{tuple(channels())=}")
    print(channel_summary("local.test"))
    # print(create_post(NewCard(subject="test", body="test", channels=["local.test"])))
