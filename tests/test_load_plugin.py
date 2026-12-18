"""The API starts without a CMS plugin: cms_plugin may be empty or left out."""

import pytest

from server.get_ome_plugins import load_plugin
from server.plugins.ome_plugin import OMEPlugin


@pytest.mark.thread_unsafe(reason="changes an environment variable")
@pytest.mark.parametrize("value", ["", None], ids=["empty", "unset"])
def test_no_cms_plugin_gives_the_base_plugin(
    monkeypatch: pytest.MonkeyPatch, value: str | None
) -> None:
    if value is None:
        monkeypatch.delenv("CMS_PLUGIN", raising=False)
    else:
        monkeypatch.setenv("CMS_PLUGIN", value)
    assert type(load_plugin()) is OMEPlugin
