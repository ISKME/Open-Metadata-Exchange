# Research: Complete the OERCommons plugin import workflow

All items below were resolved by direct investigation (reading the existing codebase and one
live web check), not assumption. There are no remaining `NEEDS CLARIFICATION` markers.

## 1. What OERCommons source_url should point to

- **Decision**: `https://oercommons.org/courses/<slug>`, built from the raw hit's
  `_source.slug`, when `slug` is present; empty string otherwise.
- **Rationale**: Confirmed live — scraping `https://oercommons.org/courses/basic-analysis-introduction-to-real-analysis`
  (the slug in the repo's own real cached fixture) returned the real OER Commons listing page
  for "Basic Analysis: Introduction to Real Analysis" by Jiří Lebl, University of Illinois at
  Urbana-Champaign, matching the fixture exactly. A second real search result
  ("Public Policy Analysis for Engineers — Open & Free" at
  `https://oercommons.org/courses/public-policy-analysis-for-engineers`) confirmed the pattern
  generalizes to other course-type resources, not just this one fixture.
- **Alternatives considered**:
  - The resource's external "View Resource" link (e.g. `https://www.jirka.org/ra/` for the
    fixture) — rejected because that is the underlying *content's* URL, not OER Commons's own
    permanent record of the resource; every other plugin in this repo (`eric`, `dspace`,
    `libretexts`) uses the *cataloging system's own* link for `source_url`, not an outbound
    link the catalog happens to point at.
  - Leaving `source_url` empty — rejected; the data needed to build it (`slug`) is already
    present in the real source record, so leaving it blank would be the same unfinished state
    the issue is about.

## 2. What SPDX expression to assign from OERCommons's `license` field

- **Decision**: Normalize unversioned CC slugs (`cc-by`, `cc-by-sa`, `cc-by-nc`, `cc-by-nc-sa`,
  `cc-by-nc-nd`, `cc-by-nd`, `cc0`/`publicdomain`) to the `-4.0` SPDX suffix (e.g.
  `cc-by-nc-sa` → `CC-BY-NC-SA-4.0`), via the new shared `OMEPlugin` helper (see item 4). Input
  not recognized is returned unchanged.
- **Rationale**: OERCommons's `_source.license` field carries no version number at all (the
  fixture's is literally `cc-by-nc-sa`). The live page for that same fixture shows the
  *specific* license as "Creative Commons Attribution Non-Commercial Share Alike" version
  **3.0** (`http://creativecommons.org/licenses/by-nc-sa/3.0/us/`) — i.e. the API field is a
  license *family*, not a specific versioned instance, and OER Commons does not expose the
  version through the search API. Guessing `3.0` from one fixture would be fabricating
  precision the data doesn't contain; defaulting to `4.0` matches the documented precedent
  every other unversioned-CC plugin in this repo already follows (`oapen_books`,
  `open_education_network`, `pressbooks`, `libretexts` all default bare CC abbreviations/slugs
  to `-4.0`).
- **Alternatives considered**:
  - Scraping the live license version per item — rejected as out of scope: it would require a
    second network call per imported record that the source schema and this issue don't call
    for, and would diverge from every sibling plugin's existing, accepted convention.
  - Leaving `spdx_license_expression` empty — rejected for the same reason as `source_url`:
    the data needed (an unambiguous license family) is present and unused today.

## 3. Whether to populate `version_url`

- **Decision**: Leave it at its empty default.
- **Rationale**: The OERCommons search-hit schema (`oercommons_models.py`'s `FieldSource`) has
  no field representing a distinct snapshot/revision of a resource — there is nothing
  non-fabricated to put there. Most plugins in this repo (everything except
  `collage_photos`, `mit_opencourseware`, `openstax`, `project_gutenberg`, `prelinger`,
  `wikipedia_images`, `thoth`) also leave it empty for the same reason.
- **Alternatives considered**: Reusing `source_url` as `version_url` — rejected; it would be a
  meaningless duplicate, not a real "this specific version" link, and no other plugin does
  this.

## 4. Where and how to add the shared CC-license→SPDX helper

- **Decision**: Add a concrete (not abstract) method to `OMEPlugin` in
  `server/plugins/ome_plugin.py`, e.g. `license_to_spdx(self, raw: str) -> str`, backed by a
  `MappingProxyType` table covering the union of formats already in use:
  - abbreviations (`"CC BY"`, `"CC BY-NC-SA"`, …) — from `open_education_network`
  - versioned names (`"CC BY 4.0"`, `"CC BY-NC-SA 4.0"`, …) — from `libretexts`
  - unversioned slugs (`"cc-by"`, `"cc-by-nc-sa"`, …) — OERCommons's own shape, not covered by
    any existing table
  - CC license URLs (`"https://creativecommons.org/licenses/by-nc-sa/4.0/"`, …) — from
    `oapen_books`/`dspace`
  - `"CC0"`/`"cc0"`/public-domain variants → `CC0-1.0`
  Unrecognized input is returned unchanged (matching every existing plugin's fallback).
- **Rationale**: Five plugins (`oapen_books`, `open_education_network`, `pressbooks`,
  `libretexts`, and `dspace` via a cross-plugin import of `oapen_books`'s private table)
  already duplicate this exact kind of table in incompatible formats. OERCommons needs the
  same capability for a sixth format (unversioned slugs) it doesn't have access to yet.
  Because `OMEPlugin` is the one file every plugin already inherits from, and the addition is
  a new method with a complete default body (not an abstract requirement), it is purely
  additive: no existing plugin subclass's code, tests, or behavior changes, satisfying the
  issue's "without breaking any existing plugins" constraint and Constitution Principle I's
  requirement that shared behavior be factored into shared server code rather than
  reached-into from one plugin to another.
- **Alternatives considered**:
  - A free module-level function in `ome_plugin.py` instead of a method — considered
    equivalent in safety, but a method on `OMEPlugin` reads more naturally as "the Plugin
    interface gained a function," matching the issue's literal wording, and lets a plugin
    override it later if a source needs different normalization rules.
  - Migrating the five existing plugins onto the new helper now — rejected for this change;
    out of scope per spec.md's assumptions, left as a explicit follow-up to avoid touching
    tested, working code outside this issue's blast radius.

## 5. How to complete the bulk-import-to-NNTP workflow

- **Decision**: Add a new script, `server/plugins/oercommons/load_oercommons_records_to_nntp.py`,
  structured like `eric/load_eric_open_records_to_nntp.py` (same `NNTPClient` usage, same
  `ConnectionRefusedError` handling for "is the Docker NNTP server running"), but correctly
  routed through the plugin and `make_plugin_article()`: for each cached/fetched raw record,
  translate it via `OERCommonsPlugin.make_metadata_card_from_json()`, build its NNTP article
  via `server/nntp_article.py`'s `make_plugin_article()` (which already handles writing the
  `_ome_item.json` side file and building the two-enclosure MIME message), and post the result
  to `ome.oercommons`. Malformed/untranslatable records are skipped and logged, not fatal.
- **Rationale**: `make_plugin_article()` already exists, is documented in
  `.github/skills/plugin.md` step 7, and is unit-tested (`tests/test_nntp_article.py`), but no
  plugin's load script actually calls it yet — `eric`'s script posts *raw* records, bypassing
  its own plugin's translation entirely. OERCommons completing its import through the
  documented, tested helper is the most direct way to "complete the resource importing
  workflow" the issue names, and becomes the first concrete example other plugins' load
  scripts can copy.
- **Alternatives considered**:
  - Extending `bulk_import.py` itself to post to NNTP inline — rejected in favor of a separate
    script, matching the existing split in `eric/` between `bulk_import.py` (fetch + cache +
    translate) and `load_eric_open_records_to_nntp.py` (publish); keeps `bulk_import.py`
    usable standalone (e.g. for tests) without requiring a live NNTP server.
  - Posting raw records like `eric`'s script does today — rejected; it is the exact pattern
    identified as incomplete/incorrect in this research, not something to replicate.
