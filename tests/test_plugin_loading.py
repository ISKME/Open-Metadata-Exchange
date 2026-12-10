from collections.abc import Iterator
from pathlib import Path

import pytest

from server import get_ome_plugins as loading
from server.get_ome_plugins import PluginLoadError, get_ome_plugins, load_plugin
from server.plugins.ome_plugin import OMEPlugin

READ_PLUGIN_FILE = loading.get_ome_plugins_from_path
PLUGIN_FILES = sorted(loading.plugins_dir.glob("*/plugin.py"))


class NeedsAMissingPackage(OMEPlugin):
    def __init__(self) -> None:
        import a_package_that_is_not_installed  # noqa: F401, PLC0415


@pytest.mark.usefixtures("fresh_plugins")
@pytest.mark.thread_unsafe(reason="clears the plugin cache of every thread")
def test_the_plugin_files_run_once(monkeypatch: pytest.MonkeyPatch) -> None:
    read: list[Path] = []

    def counting(file_path: Path) -> Iterator[type[OMEPlugin]]:
        read.append(file_path)
        return READ_PLUGIN_FILE(file_path)

    monkeypatch.setattr(loading, "get_ome_plugins_from_path", counting)
    get_ome_plugins.cache_clear()
    first = get_ome_plugins()
    assert get_ome_plugins() is first
    assert read == PLUGIN_FILES
    assert first


@pytest.mark.parametrize(
    "cms_plugin",
    [
        "server.plugins.no_such_cms.plugin.NoSuchPlugin",
        "server.plugins.ome_plugin.NoSuchPlugin",
        "NoSuchPlugin",
        f"{__name__}.NeedsAMissingPackage",
    ],
)
def test_a_cms_plugin_that_cannot_load_stops_the_node(
    monkeypatch: pytest.MonkeyPatch, cms_plugin: str
) -> None:
    monkeypatch.setenv("CMS_PLUGIN", cms_plugin)
    with pytest.raises(PluginLoadError, match=f"CMS_PLUGIN={cms_plugin} "):
        load_plugin()


@pytest.mark.parametrize("cms_plugin", [None, ""])
def test_without_cms_plugin_the_node_runs_the_generic_plugin(
    monkeypatch: pytest.MonkeyPatch, cms_plugin: str | None
) -> None:
    if cms_plugin is None:
        monkeypatch.delenv("CMS_PLUGIN", raising=False)
    else:
        monkeypatch.setenv("CMS_PLUGIN", cms_plugin)
    assert type(load_plugin()) is OMEPlugin


def test_a_cms_plugin_loads_its_class(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CMS_PLUGIN", "server.plugins.qubes.plugin.QubesPlugin")
    assert type(load_plugin()).__name__ == "QubesPlugin"
