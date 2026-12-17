import pytest

from server import utils
from server.plugins.ome_plugin import OMEPlugin
from server.schemas import ClientInfo, UserInfo


def test_a_plugin_without_channels_has_no_own_channel() -> None:
    assert utils.own_channel(OMEPlugin()) == ""


def test_the_own_channel_is_the_first_of_the_plugin() -> None:
    _slug, _description, plugin = next(iter(utils.get_channels()))
    assert utils.own_channel(plugin) == next(iter(plugin.newsgroups))


def test_a_channel_of_another_node_has_no_plugin() -> None:
    assert utils.plugin_of("ome.another-library") is None


def test_a_channel_of_a_loaded_plugin_has_that_plugin() -> None:
    slug, _description, plugin = next(iter(utils.get_channels()))
    assert utils.plugin_of(slug) is plugin


@pytest.mark.thread_unsafe(reason="replaces the site plugin and INN for every thread")
def test_explore_works_on_a_node_whose_plugin_has_no_channels(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    plugin = OMEPlugin()
    monkeypatch.setattr(utils, "site_plugin", plugin)
    monkeypatch.setattr(utils, "channels_on_inn", lambda: iter([]))
    summary = utils.explore_summary()
    assert summary.clientInfo == ClientInfo(name=plugin.site_name, slug="")
    assert summary.userInfo == UserInfo(
        email=plugin.librarian_contact,
        isAuthenticated=True,
        name=f"{plugin.site_name} Librarian",
    )


@pytest.mark.thread_unsafe(reason="replaces the site plugin and INN for every thread")
def test_browse_names_the_own_channel_as_tenant(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    slug, _description, plugin = next(iter(utils.get_channels()))
    monkeypatch.setattr(utils, "site_plugin", plugin)
    monkeypatch.setattr(utils, "channels_on_inn", lambda: iter([]))
    answer = utils.browse_results()
    assert answer.response.tenant == answer.response.request_schema == slug
    assert answer.clientInfo == ClientInfo(name=plugin.site_name, slug=slug)
    assert answer.userInfo.name == ""
