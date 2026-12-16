#!/usr/bin/env -S uv run --script
#
# /// script
# requires-python = ">=3.13"
# dependencies = [
#     "pydantic",
# ]
# ///
from datetime import datetime
from types import MappingProxyType

from pydantic import BaseModel


class EducationResource(BaseModel):
    """
    The metadata for an education resource to be communicated in the Exchange.  This
    could be a lesson plan, one or more datasets, documents, worksheets, images, or
    videos.

    Attributes:
        title: Description of title
        description: Description of description
        authors: Description of author
        authoring_institution: Description of authoring_institution
        subject_tags: Description of subject_tags
        creation_date: Description of creation_date
        last_modified_date: Description of last_modified_date
        source_url: Permanent URL where the resource can be found
        version_url: URL where this version of the resource can be found
        spdx_license_expression: License using SPDX standard https://spdx.org/licenses
        # TBD: usage: Description of usage
    """

    # from .pedigree_record import PedigreeRecord

    title: str = ""
    description: str = ""
    authors: list[str] = []
    authoring_institution: str = ""
    subject_tags: list[str] = []
    creation_date: datetime | None = None
    last_modified_date: datetime | None = None
    source_url: str = ""
    version_url: str = ""
    spdx_license_expression: str = ""


class SavedItem(BaseModel):
    """An item in the library's own CMS."""

    cms_id: str
    cms_url: str


class CMSUnreachableError(Exception):
    """The plugin could not reach its CMS. The save route answers 502."""


class CardAlreadySavedError(Exception):
    """The CMS already has an item for this card. The save route answers 409."""

    def __init__(self, existing: SavedItem, message: str = "") -> None:
        super().__init__(
            message or f"The CMS already has this card: {existing.cms_url}"
        )
        self.existing = existing


class NotAnItemLinkError(ValueError):
    """make_metadata_card_from_url got a link that is not an item of this CMS (400)."""


class ItemNotFoundError(LookupError):
    """make_metadata_card_from_url got a link to an item the CMS does not know (404)."""


class OMEPlugin:
    """
    This class is a placeholder for the OMEPlugin functionality.
    It is currently empty and does not implement any specific methods or properties.
    """

    mimetypes: tuple[str, ...] = ()
    # newsgroups is a dict but make it immutable for safety reasons. `ruff rule RUF012`
    # TODO(anooparyal): this needs to move into the OMESite class
    newsgroups: dict[str, str] = MappingProxyType({})

    site_name: str = "Generic OME Library"  # TODO(anooparyal): this
    # needs to move into the
    # OMESite class
    librarian_contact: str = "info@iskme.org"
    logo: str = (
        "https://louis.oercommons.org/static/newdesign/images/louis/oerx-logo.png"
    )

    def summarize(self, card: EducationResource) -> str:
        msg = "Not implemented yet."
        raise NotImplementedError(msg)

    def make_metadata_card_from_url(self, url: str) -> EducationResource:
        """
        This method is a placeholder for creating a metadata card.
        It currently does not implement any functionality.
        """
        msg = "This method is not implemented yet."
        raise NotImplementedError(msg)

    def make_metadata_card_from_json(self, json_payload: str) -> EducationResource:
        """
        This method is a placeholder for creating a metadata card from JSON.
        It currently does not implement any functionality.
        """
        msg = "This method is not implemented yet."
        raise NotImplementedError(msg)

    # def make_nntp_article(self, file_path: str) -> EducationResource:

    def save_resource(self, resource: EducationResource, ome_id: str) -> SavedItem:
        """Save a card from the network as an item in this library's CMS.

        `ome_id` is the Message-ID of the original article. Return
        the CMS ID and URL of the new item. Raise `CMSUnreachableError` when the
        CMS does not answer.
        """
        msg = "save_resource() not implemented in the subclass"
        raise NotImplementedError(msg)

    def cms_item_from_url(self, url: str) -> SavedItem:
        """The CMS ID and URL of the item a link points to (#228).

        Publishing stores them next to the Message-ID of the new article, so a
        second publish or a save of the card finds the item. Raise the same errors
        as `make_metadata_card_from_url()`.
        """
        msg = "cms_item_from_url() not implemented in the subclass"
        raise NotImplementedError(msg)


# TODO(anooparyal): need to create a class here called 'Site' so that
# many different sites can use the same plugin but have different
# attributes specific to the site.


def can_save(plugin: OMEPlugin) -> bool:
    """False for a plugin that keeps the default save_resource()."""
    return type(plugin).save_resource is not OMEPlugin.save_resource


def can_map(plugin: OMEPlugin) -> bool:
    """False for a plugin that keeps the default cms_item_from_url()."""
    return type(plugin).cms_item_from_url is not OMEPlugin.cms_item_from_url
