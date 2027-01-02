"""Tests for the shared OMEPlugin.license_to_spdx() CC-license normalizer.

This helper is additive: it lets a plugin like oercommons normalize a Creative Commons
license identifier without writing its own private mapping table, the way oapen_books,
open_education_network, pressbooks, and libretexts each already do. These tests confirm
it covers the shapes already used across those plugins and is a safe no-op for
anything it doesn't recognize.
"""

import pytest

from server.plugins.libretexts.plugin import (
    LICENSE_TO_SPDX as LIBRETEXTS_LICENSE_TO_SPDX,
)
from server.plugins.oapen_books.oapen_models import OAPEN_LICENSE_TO_SPDX
from server.plugins.ome_plugin import OMEPlugin
from server.plugins.open_education_network.plugin import OEN_LICENSE_TO_SPDX
from server.plugins.pressbooks.pressbooks_models import PRESSBOOKS_LICENSE_TO_SPDX

plugin = OMEPlugin()


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        # Unversioned slugs -- oercommons's own shape, the one no existing plugin
        # covered.
        ("cc-by", "CC-BY-4.0"),
        ("cc-by-sa", "CC-BY-SA-4.0"),
        ("cc-by-nc", "CC-BY-NC-4.0"),
        ("cc-by-nc-sa", "CC-BY-NC-SA-4.0"),
        ("cc-by-nc-nd", "CC-BY-NC-ND-4.0"),
        ("cc-by-nd", "CC-BY-ND-4.0"),
        ("cc0", "CC0-1.0"),
        ("publicdomain", "CC0-1.0"),
        # Bare abbreviations -- open_education_network's shape.
        ("CC BY", "CC-BY-4.0"),
        ("CC BY-NC-SA", "CC-BY-NC-SA-4.0"),
        # Versioned names -- libretexts's shape.
        ("CC BY 4.0", "CC-BY-4.0"),
        ("CC BY-NC-SA 4.0", "CC-BY-NC-SA-4.0"),
        # CC license URLs -- oapen_books/dspace's shape, version preserved dynamically.
        ("https://creativecommons.org/licenses/by/4.0/", "CC-BY-4.0"),
        ("https://creativecommons.org/licenses/by-nc-sa/4.0/", "CC-BY-NC-SA-4.0"),
        ("http://creativecommons.org/licenses/by-nc-sa/3.0/us/", "CC-BY-NC-SA-3.0"),
        ("https://creativecommons.org/publicdomain/zero/1.0/", "CC0-1.0"),
        # Case and whitespace insensitivity.
        ("  cc-by-nc-sa  ", "CC-BY-NC-SA-4.0"),
        ("CC-BY-NC-SA", "CC-BY-NC-SA-4.0"),
    ],
)
def test_license_to_spdx_known_shapes(raw: str, expected: str) -> None:
    assert plugin.license_to_spdx(raw) == expected


@pytest.mark.parametrize("raw", ["", "something-weird", "MIT", "not-a-license-at-all"])
def test_license_to_spdx_unrecognized_is_unchanged(raw: str) -> None:
    assert plugin.license_to_spdx(raw) == raw


@pytest.mark.parametrize(
    "table",
    [
        OEN_LICENSE_TO_SPDX,
        LIBRETEXTS_LICENSE_TO_SPDX,
        OAPEN_LICENSE_TO_SPDX,
        PRESSBOOKS_LICENSE_TO_SPDX,
    ],
)
def test_license_to_spdx_matches_every_existing_plugins_own_table(
    table: dict[str, str],
) -> None:
    """The shared helper must agree with every plugin's own private table for every key

    that table already defines, proving it is a safe superset rather than a conflicting
    second opinion.
    """
    for raw, expected in table.items():
        assert plugin.license_to_spdx(raw) == expected
