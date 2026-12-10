#!/usr/bin/env -S uv run --script

"""
For each plugin.py file in server/plugins/* directory read attributes such as mimetypes
or newsgroups of each class that is a subclass of OMEPlugin.
"""

import functools
import importlib.util
import inspect
import os
from collections.abc import Iterator
from pathlib import Path

from server.plugins.ome_plugin import OMEPlugin

here = Path(__file__).parent
plugins_dir = here.parent / "server" / "plugins"
GENERIC_PLUGIN = "server.plugins.ome_plugin.OMEPlugin"


class PluginLoadError(RuntimeError):
    """CMS_PLUGIN names a plugin class that this node cannot load."""


def _load_plugin(dotted_name: str) -> OMEPlugin:
    module_name, _, class_name = dotted_name.rpartition(".")
    try:
        plugin_class = getattr(importlib.import_module(module_name), class_name)
        return plugin_class()
    except (ImportError, AttributeError, ValueError) as error:
        msg = f"CMS_PLUGIN={dotted_name} cannot be loaded: {error}"
        raise PluginLoadError(msg) from error


def load_plugin() -> OMEPlugin:
    return _load_plugin(os.getenv("CMS_PLUGIN") or GENERIC_PLUGIN)


def get_ome_plugins_from_path(file_path: Path) -> Iterator[type[OMEPlugin]]:
    file_path = Path(file_path).resolve()
    module_name = file_path.stem

    spec = importlib.util.spec_from_file_location(module_name, str(file_path))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    for _name, plugin in inspect.getmembers(module, inspect.isclass):
        if (
            issubclass(plugin, OMEPlugin)
            and plugin is not OMEPlugin
            and plugin.__module__ == module.__name__
        ):
            yield plugin


@functools.cache
def get_ome_plugins() -> tuple[type[OMEPlugin], ...]:
    """The plugin classes of every server/plugins/*/plugin.py.

    The routes ask for them on every request, so the files run only once.
    """
    plugin_files = sorted(plugins_dir.glob("*/plugin.py"))
    return tuple(
        plugin for path in plugin_files for plugin in get_ome_plugins_from_path(path)
    )


def get_newsgroups_from_plugins() -> dict[str, str]:
    """
    Return the content of the newsgroups attribute of all OMEPlugins.
    """
    newsgroups = {}
    for plugin in get_ome_plugins():
        newsgroups.update(plugin.newsgroups)
    return newsgroups


if __name__ == "__main__":
    import json

    for plugin in get_ome_plugins():
        print(f"{plugin.__name__}: {plugin.mimetypes=}\n\t\t{plugin.newsgroups=}")
    print(json.dumps(get_newsgroups_from_plugins(), indent=2))
