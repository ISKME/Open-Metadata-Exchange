from collections.abc import Iterator

import pytest

from server.get_ome_plugins import get_ome_plugins


@pytest.fixture
def fresh_plugins() -> Iterator[None]:
    """Run the plugin files again, before and after a test that changes them."""
    get_ome_plugins.cache_clear()
    yield
    get_ome_plugins.cache_clear()
