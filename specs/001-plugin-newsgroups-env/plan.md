# Implementation Plan: Plugin newsgroups from environment variables

**Branch**: `001-plugin-newsgroups-env` | **Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/001-plugin-newsgroups-env/spec.md`

## Summary

Read an optional `OME_NEWSGROUPS` environment variable (a JSON object of
`{"group.name": "description"}`) at plugin-load time, in `server/get_ome_plugins.py`, the same
place `CMS_PLUGIN` is already read. When present and valid, it replaces the *loaded plugin
instance's* `newsgroups` (an instance attribute, so the plugin's class and every other plugin
are untouched), wrapped in `MappingProxyType` like the class default. `get_newsgroups_from_
plugins()` and `server/utils.py`'s `get_channels()` each layer this node's own (possibly
overridden) newsgroups on top of the union of every plugin's hardcoded default, so the
override reaches every consumer without those call sites special-casing it.

## Technical Context

**Language/Version**: Python 3.13, via `uv`
**Primary Dependencies**: none new — stdlib `os`, `json`, `types.MappingProxyType`
**Testing**: `pytest`, `pytest-run-parallel` (thread-safety harness), following the style of
the existing `tests/test_load_plugin.py` (`monkeypatch.setenv`/`delenv`,
`@pytest.mark.thread_unsafe`)
**Target Platform**: FastAPI backend (Linux container and macOS/Linux host dev)
**Project Type**: single backend service (`server/`) with a plugin architecture
**Performance Goals**: n/a — an environment variable read and a dict/JSON parse at plugin load,
not a hot path
**Constraints**: no new runtime dependency; must not change behavior when unset
**Scale/Scope**: one environment variable, four touched consumer files, no schema/data
migration

## Constitution Check

This repository's constitution (recorded locally, not part of this PR) has two principles
relevant here:

- **(I) Plugin self-containment**: every plugin integration must stay self-contained under
  `server/plugins/<source>/`, with no changes required to shared NNTP/routing code to
  add or change a source. **Compliant**: this change adds no new plugin and edits no
  `server/plugins/*/plugin.py` file. The only shared-code edits are to
  `server/get_ome_plugins.py` (where plugin *selection*, i.e. `CMS_PLUGIN`, already lives) and
  to the two places that read `plugin.newsgroups` off the union of plugins
  (`server/utils.py:get_channels`) or the loaded plugin
  (`server/get_ome_plugins.py:get_newsgroups_from_plugins`) — not to any plugin's own code, and
  no plugin needs to change to pick up this feature.
- **(II, NON-NEGOTIABLE) The FastAPI event loop must never block on INN or plugin I/O**:
  **Compliant**: the entire change is `os.getenv` plus `json.loads` of a short in-memory
  string, evaluated once when `load_plugin()` runs (at module import, and again — cheaply,
  re-instantiating the plugin class with no I/O in its `__init__` — inside
  `get_newsgroups_from_plugins()`). No network call, no disk I/O, and no new call on the
  request path blocks the event loop; this is no different in kind from the existing
  `os.getenv("CMS_PLUGIN")` read in the same function.

No complexity to track: no new dependency, no new abstraction layer, no data migration.

## Project Structure

### Documentation (this feature)

```
specs/001-plugin-newsgroups-env/
├── spec.md   # this feature's specification
├── plan.md   # this file
└── tasks.md  # dependency-ordered task list
```

### Source code (repository root)

```
server/
├── get_ome_plugins.py   # load_plugin(): reads OME_NEWSGROUPS, applies the override to the
│                        # loaded instance; get_newsgroups_from_plugins(): layers it on top
│                        # of the union of every plugin's hardcoded default
├── utils.py             # get_channels(): layers the loaded plugin's (possibly overridden)
│                        # newsgroups on top of the same union, for known_channels()
├── main.py               # unchanged: already reads plugin.newsgroups off the loaded instance
└── ome_node.py           # unchanged: already reads plugin.newsgroups off the loaded instance

config.schema.json    # new optional `newsgroups` field, mirroring `cms_plugin`
config.json.example   # left alone (the override is optional, like other optional fields)
env.j2                 # new rendered `OME_NEWSGROUPS` line, mirroring `CMS_PLUGIN`
.env.example           # new commented example line, mirroring `CMS_PLUGIN`'s section
INSTALL.md, server/README.md  # document `OME_NEWSGROUPS` / `newsgroups` next to `CMS_PLUGIN`

tests/
└── test_load_plugin.py  # new cases: unset/empty, valid override, invalid override
                          # (warning + fallback), get_newsgroups_from_plugins() reflecting it
```

## Key design decision: where the override surfaces

`CMS_PLUGIN` is documented and read in *two* places in this repository, and `OME_NEWSGROUPS`
mirrors both rather than only one:

1. **Host / pytest**: `.env.example` documents `CMS_PLUGIN` directly; `OME_NEWSGROUPS` is
   added next to it, commented out (optional), in the same format `load_plugin()` reads.
2. **Docker container**: `CMS_PLUGIN` is **not** set directly in `docker-compose.yml`'s
   `environment:` block — it is rendered into the container's `.env` from `config.json`'s
   `cms_plugin` field by `env.j2` (see `tools/docker_tools/j2_related/render_config.py`, run by
   `docker-entrypoint.sh`). `OME_NEWSGROUPS` follows the identical path: a new `newsgroups`
   field in `config.schema.json`, rendered by a new `OME_NEWSGROUPS` line in `env.j2`, default
   empty (unset) when the config omits it — not added to `docker-compose.yml` directly, since
   that would introduce a second, inconsistent configuration mechanism for the same kind of
   setting.

## Progress Tracking

- [x] Phase 0: Research (read `get_ome_plugins.py`, `ome_plugin.py`, `qubes/plugin.py`,
      `main.py`, `utils.py`, `ome_node.py`, `env.j2`, `config.schema.json`, `docker-compose.yml`
      to find the real `CMS_PLUGIN` configuration path)
- [x] Phase 1: Design (this plan)
- [x] Phase 2: Task generation (tasks.md)
- [x] Phase 3: Implementation
- [x] Phase 4: Validation (tests, thread-safety harness, pre-commit)
