# Feature Specification: Plugin newsgroups from environment variables

**Feature Branch**: `001-plugin-newsgroups-env`
**Created**: 2027-01-01
**Status**: Draft
**Input**: Upstream issue ISKME/Open-Metadata-Exchange#230

## Problem Statement

`OMEPlugin.newsgroups` is hardcoded per plugin subclass (for example
`QubesPlugin.newsgroups = {"ome.qubes": "Metadata from QUBES https://qubeshub.org"}`). A
plugin's Python code is meant to be reusable: the same CMS plugin (HubZero, for one) can serve
more than one library, but two installations of the same plugin code cannot each have their
own newsgroup name today, because the name is baked into the class rather than read from the
node's own configuration at load time. `CMS_PLUGIN` already solves the equivalent problem for
*which* plugin class a node loads, by reading an environment variable at plugin-load time
(`server/get_ome_plugins.py:load_plugin`); `newsgroups` needs the same treatment.

## Primary Scenario

**P1**: An operator runs two HubZero-based libraries, each as its own OME node, sharing the
same plugin code. Each node's `docker-compose.yml` (or, for a container, `config.json`) sets
its own newsgroup name and description for its node via an environment variable, so the two
nodes publish to `ome.library-a` and `ome.library-b` respectively without forking or editing
the plugin's Python source.

### Acceptance Scenarios

1. **Given** a node with `CMS_PLUGIN` set and no `OME_NEWSGROUPS` set, **When** the node loads
   its plugin, **Then** the plugin's newsgroups are exactly its hardcoded class default
   (current behavior, unchanged).
2. **Given** a node with `CMS_PLUGIN` set and `OME_NEWSGROUPS` set to a JSON object of
   `{"group.name": "description"}`, **When** the node loads its plugin, **Then** the loaded
   plugin's `newsgroups` is that object, and every existing consumer that reads
   `plugin.newsgroups` off the loaded plugin (`server/main.py`, `server/ome_node.py`,
   `server/utils.py`, `server/get_ome_plugins.py`) sees the override without being changed to
   special-case it.
3. **Given** `OME_NEWSGROUPS` set to something that is not a JSON object of strings (invalid
   JSON, a list, non-string values), **When** the node loads its plugin, **Then** it logs a
   warning and keeps the plugin's hardcoded default newsgroups, exactly as if `OME_NEWSGROUPS`
   were unset (never raises, never stops the node).
4. **Given** a node with `OME_NEWSGROUPS` overriding its own plugin, **When** another plugin
   class is inspected (for example by `get_newsgroups_from_plugins()`, which lists every known
   plugin's newsgroups to describe channels on INN), **Then** that other plugin's own
   hardcoded newsgroups are untouched by this node's override.

## Functional Requirements

- **FR-001**: Unset (or empty-string) `OME_NEWSGROUPS` MUST preserve the current hardcoded
  `newsgroups` behavior exactly, for every plugin.
- **FR-002**: A valid `OME_NEWSGROUPS` (a JSON object of string to string) MUST override the
  `newsgroups` of the plugin `CMS_PLUGIN` selects, and that override MUST reach every existing
  consumer of `plugin.newsgroups` without changes to those call sites.
- **FR-003**: The immutability pattern already used for `newsgroups` (wrapped in
  `MappingProxyType`, per the existing "for safety" comment in `server/plugins/ome_plugin.py`)
  MUST be preserved for the overridden mapping too.
- **FR-004**: An invalid `OME_NEWSGROUPS` MUST NOT raise or stop the node; it MUST log a
  warning and fall back to the default.
- **FR-005**: The override MUST be scoped to the loaded plugin only; it MUST NOT change the
  hardcoded `newsgroups` of the plugin's class (so other instances, and other plugins, are
  unaffected).

## Success Criteria

- `uv run pytest tests/test_load_plugin.py -v` passes, including new cases for: no override
  (unset/empty), a valid override (limited to the loaded plugin, class untouched), an invalid
  override (warning logged, default kept), and `get_newsgroups_from_plugins()` reflecting the
  override for the node's own plugin while leaving other plugins' defaults alone.
- `uv run pytest tests/test_card_mapping.py -v` (unrelated to this change, run to catch any
  regression) passes.
- `uv run pytest tests/test_load_plugin.py --iterations=8 --parallel-threads=auto
  --ignore-gil-enabled` passes: the new tests change an environment variable, so they are
  marked `thread_unsafe` like the existing `CMS_PLUGIN` tests, and the harness runs them
  sequentially rather than in parallel.
- `pre-commit run --files <changed files>` is clean (ruff, codespell, rumdl, auto-walrus).

## Assumptions

- **Env var name**: `OME_NEWSGROUPS`, mirroring `CMS_PLUGIN` (no `CMS_` prefix, since the
  override is not CMS-specific: it is a node-level setting like `OME_DATABASE_URL`).
- **Format**: a JSON object string, e.g. `{"ome.qubes": "Metadata from QUBES
  https://qubeshub.org"}`, matching the shape of `OMEPlugin.newsgroups` itself (`dict[str,
  str]`) rather than inventing a new delimited mini-syntax.
- **Configuration surface**: `CMS_PLUGIN` itself is documented and read in two places in this
  repository: `.env.example` (for FastAPI or pytest on the host) and `config.json` /
  `config.schema.json` / `env.j2` (rendered into the container's `.env` at start, for Docker).
  `OME_NEWSGROUPS` mirrors both, as `newsgroups` in `config.json` / `config.schema.json`
  and a rendered `OME_NEWSGROUPS` line in `env.j2`, rather than being added directly to
  `docker-compose.yml`'s plain `environment:` block (which does not set `CMS_PLUGIN` either).
