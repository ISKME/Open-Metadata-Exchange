# Tasks: Plugin newsgroups from environment variables

**Input**: Design documents from `specs/001-plugin-newsgroups-env/`
**Branch**: `001-plugin-newsgroups-env` (shipped as `fix/230-plugin-newsgroups-env`)

## Phase 1: Implementation

- [X] T001 Add `_newsgroups_override()` to `server/get_ome_plugins.py`: reads
      `OME_NEWSGROUPS`, returns `None` when unset/empty, a `dict[str, str]` when it parses as
      a JSON object of strings, and `None` (with a logged warning) otherwise.
- [X] T002 Apply the override in `load_plugin()` (`server/get_ome_plugins.py`): set it as an
      instance attribute (`plugin.newsgroups = MappingProxyType(override)`) on the returned
      plugin only, after instantiation, preserving the existing `MappingProxyType` immutability
      pattern.
- [X] T003 Layer the (possibly overridden) loaded plugin's newsgroups on top of the union in
      `get_newsgroups_from_plugins()` (`server/get_ome_plugins.py`), so
      `server/ome_node.py:channels()` describes this node's own channel with the override.
- [X] T004 Layer `site_plugin.newsgroups` (already the overridden instance, imported as
      `server.ome_node.plugin`) on top of `get_channels()` in `server/utils.py`, so
      `known_channels()` (used by Explore/search/subscriptions) picks up the override too.
- [X] T005 Mirror `CMS_PLUGIN`'s host-side documentation: add a commented `OME_NEWSGROUPS`
      example to `.env.example`, next to `CMS_PLUGIN`.
- [X] T006 Mirror `CMS_PLUGIN`'s container-side configuration: add `newsgroups` to
      `config.schema.json`, and an `OME_NEWSGROUPS` line to `env.j2` that renders it (default
      empty/unset when the config omits it, exactly like `cms_plugin`'s own default).
- [X] T007 Document `OME_NEWSGROUPS` / `newsgroups` in `INSTALL.md` (next to the existing
      `cms_plugin`/`CMS_PLUGIN` paragraph) and `server/README.md` (next to the existing
      `CMS_PLUGIN` host-dev paragraph).

## Phase 2: Tests

- [X] T008 `tests/test_load_plugin.py`: unset/empty `OME_NEWSGROUPS` keeps the plugin's
      hardcoded default (`test_without_ome_newsgroups_the_plugin_keeps_its_own`).
- [X] T009 `tests/test_load_plugin.py`: a valid `OME_NEWSGROUPS` overrides the loaded
      instance only, leaving the plugin's class untouched
      (`test_ome_newsgroups_overrides_the_loaded_plugin_only`).
- [X] T010 `tests/test_load_plugin.py`: an invalid `OME_NEWSGROUPS` (bad JSON, a list, non-
      string values, a JSON string) logs a warning naming `OME_NEWSGROUPS` and falls back to
      the default (`test_an_invalid_ome_newsgroups_is_ignored_with_a_warning`, parametrized).
- [X] T011 `tests/test_load_plugin.py`: `get_newsgroups_from_plugins()` reflects the override
      for this node's own plugin while leaving another plugin's own default newsgroup
      untouched (`test_get_newsgroups_from_plugins_reflects_the_override`).

## Phase 3: Validation

- [X] T012 `uv run pytest tests/test_load_plugin.py tests/test_plugin_loading.py -v` — 21
      passed.
- [X] T013 `uv run pytest tests/test_load_plugin.py --iterations=8 --parallel-threads=auto
      --ignore-gil-enabled` — 10 passed (every new/changed test is `thread_unsafe`, so the
      harness runs it sequentially rather than in parallel, same as the existing `CMS_PLUGIN`
      tests).
- [X] T014 `pre-commit run --files <every changed file>` — clean (auto-walrus and ruff-format
      applied two mechanical fixes, re-run confirmed clean; ruff check, codespell, rumdl all
      passed).
- [X] T015 `tests/test_card_mapping.py` and any test importing `server.main`/`server.ome_node`
      need a live INN on port 119 at import time (pre-existing: `server/connection_pool.py`
      registers a pool with `least_one=True`, unrelated to this change — confirmed via a
      `git stash` baseline check that the same collection error happens without this diff).
      `docker compose up -d nntp-server` failed in this sandbox's Docker (its custom bridge
      network with static IPv4 addressing was rejected: "network ... not found" after create).
      Not run here; instead, every consumer of `plugin.newsgroups` in `server/main.py`,
      `server/ome_node.py` and `server/utils.py`, and the existing INN-dependent tests that
      exercise `utils.get_channels()`/`known_channels()` (`tests/test_foreign_channel.py`,
      `tests/test_missing_groups.py`, `tests/test_subscribed_resources.py`), were traced by
      hand against the new code to confirm behavior is unchanged when `OME_NEWSGROUPS` is
      unset. Flagged in the PR body rather than silently skipped.
