"""The API starts without a CMS plugin: cms_plugin may be empty or left out."""

import logging

import pytest

from server.get_ome_plugins import get_newsgroups_from_plugins, load_plugin
from server.plugins.ome_plugin import OMEPlugin
from server.plugins.qubes.plugin import QubesPlugin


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


# ---------- OME_NEWSGROUPS overrides the loaded plugin's newsgroups ----------


@pytest.mark.thread_unsafe(reason="changes environment variables")
@pytest.mark.parametrize("value", ["", None], ids=["empty", "unset"])
def test_without_ome_newsgroups_the_plugin_keeps_its_own(
    monkeypatch: pytest.MonkeyPatch, value: str | None
) -> None:
    monkeypatch.setenv("CMS_PLUGIN", "server.plugins.qubes.plugin.QubesPlugin")
    if value is None:
        monkeypatch.delenv("OME_NEWSGROUPS", raising=False)
    else:
        monkeypatch.setenv("OME_NEWSGROUPS", value)
    assert dict(load_plugin().newsgroups) == dict(QubesPlugin.newsgroups)


@pytest.mark.thread_unsafe(reason="changes environment variables")
def test_ome_newsgroups_overrides_the_loaded_plugin_only(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("CMS_PLUGIN", "server.plugins.qubes.plugin.QubesPlugin")
    monkeypatch.setenv("OME_NEWSGROUPS", '{"ome.acme": "Metadata from Acme Library"}')
    plugin = load_plugin()
    assert dict(plugin.newsgroups) == {"ome.acme": "Metadata from Acme Library"}
    # The class, and so any other instance, is untouched.
    assert dict(QubesPlugin.newsgroups) == {
        "ome.qubes": "Metadata from QUBES https://qubeshub.org"
    }


@pytest.mark.thread_unsafe(reason="changes environment variables")
@pytest.mark.parametrize(
    "value",
    ["not json", "[1, 2]", '{"ome.acme": 1}', '"just a string"'],
    ids=["not-json", "not-an-object", "not-all-strings", "a-json-string"],
)
def test_an_invalid_ome_newsgroups_is_ignored_with_a_warning(
    monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture, value: str
) -> None:
    monkeypatch.setenv("CMS_PLUGIN", "server.plugins.qubes.plugin.QubesPlugin")
    monkeypatch.setenv("OME_NEWSGROUPS", value)
    with caplog.at_level(logging.WARNING, logger="server.get_ome_plugins"):
        plugin = load_plugin()
    assert dict(plugin.newsgroups) == dict(QubesPlugin.newsgroups)
    assert "OME_NEWSGROUPS" in caplog.text


@pytest.mark.thread_unsafe(reason="changes environment variables")
def test_get_newsgroups_from_plugins_reflects_the_override(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """ome_node.channels() describes every INN group from this union: this node's
    own group must show its overridden description too, not the class default."""
    monkeypatch.setenv("CMS_PLUGIN", "server.plugins.qubes.plugin.QubesPlugin")
    monkeypatch.setenv("OME_NEWSGROUPS", '{"ome.acme": "Metadata from Acme Library"}')
    newsgroups = get_newsgroups_from_plugins()
    assert newsgroups["ome.acme"] == "Metadata from Acme Library"
    # Another plugin's own default is untouched by this node's override.
    assert newsgroups["ome.qubes"] == "Metadata from QUBES https://qubeshub.org"
