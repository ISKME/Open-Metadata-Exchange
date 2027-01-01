#!/usr/bin/env -S uv run --script

"""
For each plugin.py file in server/plugins/* directory read attributes such as mimetypes
or newsgroups of each class that is a subclass of OMEPlugin.
"""

import functools
import importlib.util
import inspect
import json
import logging
import os
from collections.abc import Iterator
from pathlib import Path
from types import MappingProxyType

from server.plugins.ome_plugin import OMEPlugin

here = Path(__file__).parent
plugins_dir = here.parent / "server" / "plugins"
GENERIC_PLUGIN = "server.plugins.ome_plugin.OMEPlugin"

logger = logging.getLogger(__name__)


class PluginLoadError(RuntimeError):
    """CMS_PLUGIN names a plugin class that this node cannot load."""


def _plugin_class(dotted_name: str) -> type[OMEPlugin]:
    module_name, _, class_name = dotted_name.rpartition(".")
    try:
        found = getattr(importlib.import_module(module_name), class_name)
    except (ImportError, AttributeError, ValueError) as error:
        msg = f"CMS_PLUGIN={dotted_name} cannot be loaded: {error}"
        raise PluginLoadError(msg) from error
    if not (inspect.isclass(found) and issubclass(found, OMEPlugin)):
        msg = f"CMS_PLUGIN={dotted_name} is not a subclass of OMEPlugin"
        raise PluginLoadError(msg)
    return found


def _newsgroups_override() -> dict[str, str] | None:
    """The OME_NEWSGROUPS override for this node's plugin, or None to keep its default.

    OME_NEWSGROUPS names a JSON object of {"group.name": "description"}, the same way
    CMS_PLUGIN names the plugin class: set next to it (in docker-compose.yml, or
    config.json's `newsgroups` for a container, see env.j2), so the same plugin code
    can give two installations of the same CMS (two HubZero libraries, for example)
    their own newsgroup names without editing the plugin's source. Unset, empty, not
    valid JSON, or not an object of strings: logs a warning and keeps the plugin's own
    hardcoded newsgroups, exactly as if OME_NEWSGROUPS had never been set.
    """
    raw = os.getenv("OME_NEWSGROUPS")
    if not raw:
        return None
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as error:
        logger.warning("OME_NEWSGROUPS is not valid JSON, ignoring it: %s", error)
        return None
    if not isinstance(parsed, dict) or not all(
        isinstance(key, str) and isinstance(value, str) for key, value in parsed.items()
    ):
        logger.warning(
            "OME_NEWSGROUPS must be a JSON object of strings, ignoring it: %r", raw
        )
        return None
    return parsed


def load_plugin() -> OMEPlugin:
    dotted_name = os.getenv("CMS_PLUGIN")
    if not dotted_name:
        logger.warning(
            "CMS_PLUGIN is not set: this node runs the generic plugin "
            "and has no own channel"
        )
        dotted_name = GENERIC_PLUGIN
    plugin = _plugin_class(dotted_name)()
    if (override := _newsgroups_override()) is not None:
        # An instance attribute, so only this loaded plugin changes: its class (and
        # any other plugin's newsgroups) are untouched.
        plugin.newsgroups = MappingProxyType(override)
    return plugin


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

    The routes ask for them on every request, so the result is cached and each
    plugin file runs only once.
    """
    plugin_files = sorted(plugins_dir.glob("*/plugin.py"))
    return tuple(
        plugin for path in plugin_files for plugin in get_ome_plugins_from_path(path)
    )


def get_newsgroups_from_plugins() -> dict[str, str]:
    """
    Return the content of the newsgroups attribute of all OMEPlugins.

    get_ome_plugins() scans server/plugins/*/plugin.py itself, so the classes it
    returns are not the one CMS_PLUGIN selects (and OME_NEWSGROUPS may override):
    load_plugin()'s own newsgroups are layered on top, last, so this node's own
    channel keeps its overridden description here too.
    """
    newsgroups = {}
    for plugin in get_ome_plugins():
        newsgroups.update(plugin.newsgroups)
    newsgroups.update(load_plugin().newsgroups)
    return newsgroups


if __name__ == "__main__":
    import json

    for plugin in get_ome_plugins():
        print(f"{plugin.__name__}: {plugin.mimetypes=}\n\t\t{plugin.newsgroups=}")
    print(json.dumps(get_newsgroups_from_plugins(), indent=2))
