# Tasks: Complete the OERCommons plugin import workflow

**Input**: Design documents from `/specs/009-oerc-plugin-import/`
**Prerequisites**: plan.md, research.md, data-model.md, contracts/plugin-interface.md, quickstart.md

Tests are included: this repo's contribution policy and the task brief require shift-left
unit/integration testing before a PR.

## Phase 1: Setup

- [x] T001 Confirm current plugin-directory/channel counts are unaffected baseline: run
  `find server/plugins -mindepth 1 -maxdepth 1 -type d | wc -l` (confirmed: 19 directories)
  and `grep -n "len(channels) ==" tests/test_ome_node.py` (confirmed: single assertion,
  `len(channels) == 18`) to record the pre-change numbers (no file changes in this task;
  informational gate for later verification).

## Phase 2: Foundational (blocking prerequisites)

- [ ] T002 Add `license_to_spdx(self, raw: str) -> str` to `OMEPlugin` in
  `server/plugins/ome_plugin.py`, backed by a new module-level `MappingProxyType` table
  (per `contracts/plugin-interface.md` and `research.md` item 4) covering: CC abbreviations
  (`"CC BY"`, `"CC BY-SA"`, `"CC BY-NC"`, `"CC BY-NC-SA"`, `"CC BY-NC-ND"`, `"CC BY-ND"`,
  `"CC0"`), versioned names (same set + `" 4.0"`), unversioned slugs (`"cc-by"`, `"cc-by-sa"`,
  `"cc-by-nc"`, `"cc-by-nc-sa"`, `"cc-by-nc-nd"`, `"cc-by-nd"`, `"cc0"`, `"publicdomain"`), and
  `creativecommons.org` license URLs (`/licenses/<type>/4.0/` and
  `/publicdomain/zero/1.0/` forms). Case/whitespace-insensitive lookup; return the input
  unchanged when not found. This method must not alter any other attribute/method on
  `OMEPlugin` or any subclass.
- [ ] T003 [P] Add a unit test module `tests/test_ome_plugin_license_to_spdx.py` covering:
  each of the four input shapes from T002 resolving to the expected SPDX id, an unrecognized
  string returned unchanged, empty string returned unchanged, and case/whitespace variants
  (e.g. `"cc-by-nc-sa"` vs `"CC-BY-NC-SA"` vs `" cc-by-nc-sa "`).
- [ ] T004 [P] Establish the before-change baseline for the five plugins that keep their own
  private license tables. Confirmed: only `dspace` has dedicated test files today
  (`tests/test_dspace_bootstrap.py`, `tests/test_dspace_bulk_import.py`,
  `tests/test_dspace_plugin.py`, `tests/test_dspace_publish_collection.py`,
  `tests/test_dspace_save.py`, `tests/test_seed_dspace.py`); `oapen_books`,
  `open_education_network`, `pressbooks`, and `libretexts` have no dedicated test files. Run
  `uv run pytest tests/test_dspace_bootstrap.py tests/test_dspace_bulk_import.py
  tests/test_dspace_plugin.py tests/test_dspace_publish_collection.py tests/test_dspace_save.py
  tests/test_seed_dspace.py -q` and record the pass count — this is the baseline T012 must
  reproduce unchanged. For the other four plugins, the safety proof is T013's direct
  comparison against their private tables (no existing test suite to regress).

**Checkpoint**: shared helper exists and is independently tested before any plugin consumes it.

---

## Phase 3: User Story 1 - A librarian's OERCommons metadata carries a usable link and license (Priority: P1)

**Goal**: `OERCommonsPlugin.make_metadata_card_from_json()` populates real `source_url` and
`spdx_license_expression` values from the real source record.

**Independent Test**: Translate `server/plugins/oercommons/oercommons_item.json` (the existing
real fixture) and confirm `source_url` and `spdx_license_expression` are both non-empty and
correct per `data-model.md`'s `EducationResource.source_url` /
`EducationResource.spdx_license_expression` mapping.

### Tests for User Story 1

- [ ] T005 [P] [US1] Extend `tests/test_oercommons_bulk_import.py` with:
  `test_bulk_translate_sets_source_url` (asserts
  `cards[0].source_url == "https://oercommons.org/courses/" + hit["_source"]["slug"]`, per
  `data-model.md`'s `EducationResource.source_url` mapping),
  `test_bulk_translate_sets_spdx_license_expression` (asserts `cards[0].spdx_license_expression`
  is non-empty and equals the expected normalized id for the fixture's
  `_source.license == "cc-by-nc-sa"`, i.e. `"CC-BY-NC-SA-4.0"`, per
  `data-model.md`'s `EducationResource.spdx_license_expression` mapping),
  `test_bulk_translate_leaves_version_url_empty` (asserts `cards[0].version_url == ""`, per
  `data-model.md`'s `EducationResource.version_url` row), and
  `test_bulk_translate_missing_slug_or_license` (construct a hit dict with `slug`/`license`
  deleted from `_source` and assert the corresponding output field stays `""` rather than
  raising).

### Implementation for User Story 1

- [ ] T006 [US1] In `server/plugins/oercommons/plugin.py`, update
  `make_metadata_card_from_json()` to set `source_url` from `oercommons_item.field_source.slug`
  (via `f"https://oercommons.org/courses/{slug}"` when truthy, else `""`) and
  `spdx_license_expression` via `self.license_to_spdx(oercommons_item.field_source.license)`
  when `license` is truthy, else `""`. Leave `version_url` unset (default `""`) with a short
  comment citing why (per `research.md` item 3). Remove the now-redundant private
  license-table code path if one was scaffolded in T002 testing — OERCommons must call the
  shared `OMEPlugin.license_to_spdx()`, not define its own table (FR-006).
  Depends on: T002.
- [ ] T007 [US1] Run `uv run pytest tests/test_oercommons_bulk_import.py -q` and fix any
  failures until T005's new tests and the pre-existing tests in that file all pass.
  Depends on: T005, T006.

**Checkpoint**: User Story 1 is independently complete and testable — OERCommons cards now
carry real `source_url`/`spdx_license_expression`.

---

## Phase 4: User Story 2 - A batch of OERCommons resources can actually be published to the exchange (Priority: P1)

**Goal**: A runnable path turns cached/fetched OERCommons records into NNTP articles posted to
`ome.oercommons`, using `make_plugin_article()`.

**Independent Test**: Run the new load script against a small real cached sample with a local
NNTP server; confirm each posted article is read back with matching title/attachments, and a
deliberately malformed record in the batch is skipped without aborting the run.

### Tests for User Story 2

- [ ] T008 [P] [US2] Add `tests/test_oercommons_load_to_nntp.py` with a unit-level test
  (no NNTP server required) that calls the new script's translate-and-build-article function
  directly against `server/plugins/oercommons/oercommons_item.json` and asserts the returned
  `EmailMessage` has the card's title as `Subject` and two JSON attachments (mirrors
  `tests/test_nntp_article.py`'s existing assertions), plus a test that a deliberately
  malformed record (e.g. `{"not_a_real_field": 42}`) is skipped (returns `None`/raises a
  caught, logged exception — match whatever T009 implements) without raising out of the
  batch-processing function.
- [ ] T009 [P] [US2] Add an NNTP-dependent integration test in
  `tests/test_oercommons_load_to_nntp.py` (or a separate file), following Constitution
  Principle IV: depend on `NNTP_SERVER`/the project's existing INN test fixtures from
  `tests/conftest.py` and skip cleanly when not present. It should post one translated
  fixture article to `ome.oercommons` and read it back, asserting the subject and attachment
  filenames match what was posted.

### Implementation for User Story 2

- [ ] T010 [US2] Create `server/plugins/oercommons/load_oercommons_records_to_nntp.py`
  (executable, PEP 723 header with `pynntp` dependency, matching
  `eric/load_eric_open_records_to_nntp.py`'s structure per `contracts/plugin-interface.md`):
  read cached OERCommons records (reuse `bulk_import.py`'s cache file/format), for each record
  build an NNTP article via `server.nntp_article.make_plugin_article()` with
  `OERCommonsPlugin()`, post it to `ome.oercommons` via `nntp.NNTPClient`, skip and log
  (`logging.warning`) any record that fails translation/posting, and print a final
  posted-count summary. Reuse the `eric` script's `ConnectionRefusedError` →
  "Is the Docker-based NNTP server running?" handling verbatim in spirit.
  Depends on: T006 (plugin must already produce correct cards).
- [ ] T011 [US2] Mark the new script executable: `git add --chmod=+x
  server/plugins/oercommons/load_oercommons_records_to_nntp.py` (per `.github/skills/plugin.md`'s
  "mark the file executable" requirement for plugin scripts).
  Depends on: T010.

**Checkpoint**: User Story 2 is independently complete — running the new script against real
cached data posts real, readable NNTP articles.

---

## Phase 5: User Story 3 - Future plugins don't have to reinvent a CC-license lookup (Priority: P2)

**Goal**: Confirm the shared helper added in Phase 2 is safe for, and not required by, every
other existing plugin, and that the issue's "what additional functions are needed in the
Plugin interface" question is answered in the PR description.

**Independent Test**: Re-run the baseline suites captured in T004 and confirm identical
results; call `license_to_spdx()` directly with one example of each shape already used by
`oapen_books`, `open_education_network`, `pressbooks`, and `libretexts` and confirm each
matches that plugin's own existing output for the same input.

### Tests for User Story 3

- [ ] T012 [P] [US3] Re-run the exact `dspace` test command from T004 and diff the pass/fail
  counts against the recorded baseline — must be identical (FR-005, SC-004).
- [ ] T013 [P] [US3] Extend `tests/test_ome_plugin_license_to_spdx.py` (from T003) with one
  parametrized case per existing plugin's license table — e.g.
  `license_to_spdx("CC BY-NC-SA") == OEN_LICENSE_TO_SPDX["CC BY-NC-SA"]`,
  `license_to_spdx("CC BY-SA 4.0") == LICENSE_TO_SPDX["CC BY-SA 4.0"]` (libretexts),
  `license_to_spdx("https://creativecommons.org/licenses/by/4.0/") ==
  OAPEN_LICENSE_TO_SPDX["https://creativecommons.org/licenses/by/4.0/"]` — importing each
  plugin's existing table read-only for comparison (SC-003).

### Implementation for User Story 3

- [ ] T014 [US3] No production code change (the helper already exists from Phase 2); this
  story is verification-only. If T012/T013 reveal any mismatch, fix
  `license_to_spdx()`'s table in `server/plugins/ome_plugin.py` (not the other plugins' own
  tables) until both pass.

**Checkpoint**: The interface addition is proven additive and aligned with every existing
plugin's own expected output.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T015 [P] Complete `server/plugins/oercommons/README.md` per `.github/skills/plugin.md`'s
  required shape: source API/search URL (`https://oercommons.org/api/v1/materials/search`),
  sample dataset/fixture files (`oercommons_item.json`, `oercommons.json`,
  `oercommons_ome_item.json`, `oercommons_article.eml`), a table of key plugin files (now
  including the new `load_oercommons_records_to_nntp.py`), while preserving the exact
  generated-docs marker and keeping `oercommons/README.md` registered in
  `server/plugins/README.md`'s toctree (confirm it already is; add it if not).
- [ ] T016 Run `PYTHONPATH="." scripts/sync_plugin_docs.py && uv run sphinx-build -c docs .
  docs/_build/html && test -f docs/_build/html/server/plugins/oercommons/README.html` and fix
  any failure before proceeding.
- [ ] T017 Run `./server/get_ome_plugins.py` and confirm `OERCommonsPlugin` is discovered with
  unchanged `mimetypes`/`newsgroups` (FR-011, SC-005).
- [ ] T018 Re-verify `tests/test_ome_node.py`'s `len(channels) ==` assertions against
  `find server/plugins -mindepth 1 -maxdepth 1 -type d | wc -l` using T001's baseline; update
  them only if they actually changed (expected: no change, since no newsgroup was added).
- [ ] T019 Run `uvx pre-commit run --all-files` and fix any reported issue.
- [ ] T020 Run the full relevant suite one more time:
  `uv run pytest tests/test_oercommons_bulk_import.py tests/test_oercommons_load_to_nntp.py
  tests/test_nntp_article.py tests/test_ome_plugin_license_to_spdx.py tests/test_ome_node.py -q`
  and record the final pass/fail counts for the PR description's Testing section.

## Dependencies & Execution Order

- Phase 1 (T001) → Phase 2 (T002-T004) → User Story 1 (T005-T007) → User Story 2 (T008-T011)
  → User Story 3 (T012-T014) → Polish (T015-T020).
- User Story 2 depends on User Story 1's corrected `plugin.py` (T006) producing correct cards
  before its load script is meaningful, so stories are sequential here despite both being P1.
- User Story 3 only needs Phase 2's helper (T002); it could run in parallel with User Story 1
  or 2 if desired, but is ordered last here since it is pure verification.

## Parallel Execution Examples

- T003 and T004 can run in parallel (different files, no shared state).
- T005 can be written in parallel with T002/T003 (test-first), then T006 implements against it.
- T008 and T009 can be written in parallel (different test concerns: pure unit vs.
  NNTP-dependent integration).
- T012 and T013 can run in parallel.

## Implementation Strategy

**MVP = User Story 1 only** (T001-T007): fixes the most visible, most literal complaint in the
issue (blank `source_url`/`spdx_license_expression`) with no new script and no NNTP
dependency — deployable and reviewable on its own. User Story 2 (the NNTP publish path) and
User Story 3 (the interface generalization + cross-plugin safety proof) are each additional,
independently valuable increments on top of the MVP, delivered in the same PR per this issue's
scope but structured so each could have shipped alone.
