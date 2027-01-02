# Feature Specification: Complete the OERCommons plugin import workflow

**Feature Branch**: `feat/240-oerc-plugin-import`

**Created**: 2027-01-02

**Status**: Draft

**Input**: GitHub issue #240 — "OERC Plugin: Complete the import": "Complete the resource
importing workflow for the OERC plugin. That should inform what additional functions are
needed in the Plugin interface for other plugins to implement."

## Investigation summary (done before writing this spec)

`server/plugins/oercommons/` already has the full file set required by
`.github/skills/plugin.md` (`__init__.py`, `oercommons_models.py`, `plugin.py`,
`bulk_import.py`, a real cached `oercommons_item.json`/`oercommons.json` sample hit, its
translated `oercommons_ome_item.json`, a pre-built `oercommons_article.eml`, and a `README.md`
with the generated-docs marker), plus an existing `tests/test_oercommons_bulk_import.py`. It is
**not** a blank slate. The issue's one comment (from `jsgoecke`) asks three scoping questions
without claiming the work is already done or superseded elsewhere; this spec answers them:

- *Which step is missing* — the mapping step (source_url/spdx_license_expression are never
  filled in) and the publish-to-INN step (nothing turns a bulk-imported batch into posted NNTP
  articles). Not the initial harvest/listing (already works) or de-duplication (no plugin in
  this repo does de-dup today, so it's not part of "complete").
- *Known-bad example* — the checked-in `oercommons_article.eml` itself: it shows
  `source_url`, `version_url`, and `spdx_license_expression` all `""` for a real resource whose
  source record has a usable `slug` and `license`.
- *Candidate interface addition* — yes, a concrete one was found by comparison: a shared
  CC-license→SPDX normalizer on the base `OMEPlugin` class (see below).

The real gaps, found by reading every file and comparing against `server/plugins/eric/` (the
most complete reference plugin):

1. `OERCommonsPlugin.make_metadata_card_from_json()` leaves `source_url`,
   `version_url`, and `spdx_license_expression` empty even though the raw source record
   carries a usable `slug` and `license` field for two of the three.
2. Nothing in the OERCommons plugin actually finishes "importing" a resource end-to-end:
   `bulk_import.py` stops at producing `EducationResource` dicts; nothing builds an NNTP
   article from them or posts it to the `ome.oercommons` newsgroup. `server/nntp_article.py`
   already has a `make_plugin_article()` helper built for exactly this, but no plugin's
   bulk-import/load script in the codebase calls it yet (the closest precedent,
   `eric/load_eric_open_records_to_nntp.py`, posts raw untranslated records instead).
3. Five other plugins (`oapen_books`, `open_education_network`, `pressbooks`, `libretexts`,
   and `dspace` via a cross-plugin import) each maintain their own private CC-license→SPDX
   mapping table in incompatible formats. OERCommons needs the same kind of lookup for its own
   unversioned license slugs and has nothing to reuse — this is the interface gap the issue
   asks this work to surface.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A librarian's OERCommons metadata carries a usable link and license (Priority: P1)

When OME imports an OERCommons resource, the resulting card should let a person reading it on
another node click through to the real OERCommons page and see a real license, not blank
fields, so the card is as useful as any other plugin's.

**Why this priority**: Without this, every OERCommons card published to the exchange is
missing two of its most commonly used fields, which is the core complaint behind the issue.

**Independent Test**: Translate the existing real `oercommons_item.json` fixture through
`OERCommonsPlugin.make_metadata_card_from_json()` and confirm `source_url` points at the
resource's real OERCommons course page and `spdx_license_expression` is a valid SPDX
identifier derived from the source's license slug.

**Acceptance Scenarios**:

1. **Given** a raw OERCommons search-hit JSON record with a `slug` and a `license` field,
   **When** it is translated into an `EducationResource`, **Then** `source_url` is the
   record's OERCommons course page and `spdx_license_expression` is a non-empty SPDX
   expression.
2. **Given** a raw OERCommons record missing `slug` or `license`, **When** it is translated,
   **Then** the corresponding field stays at its empty default instead of raising or
   fabricating a value.

---

### User Story 2 - A batch of OERCommons resources can actually be published to the exchange (Priority: P1)

A librarian (or an automated job) running the OERCommons bulk import should end with real
articles posted to the `ome.oercommons` newsgroup, not just a JSON file sitting on disk.

**Why this priority**: "Complete the resource importing workflow" is the issue's literal ask;
without this step nothing OERCommons fetches ever reaches the exchange.

**Independent Test**: Run the completed import path against a small real cached sample,
confirm an NNTP article is built (subject, body, both JSON enclosures) for each translated
record and can be posted to and read back from a local INN instance.

**Acceptance Scenarios**:

1. **Given** cached OERCommons search results, **When** the bulk import runs, **Then** one
   NNTP article is produced per successfully-translated record, each with the OME card as the
   body and both the raw and translated JSON as enclosures.
2. **Given** a running NNTP server with the `ome.oercommons` newsgroup, **When** the import
   posts its articles, **Then** each article can be read back from that newsgroup with the
   same title and attachments it was posted with.
3. **Given** a raw record that fails translation, **When** the bulk import runs, **Then** that
   record is skipped and logged, and the rest of the batch still completes.

---

### User Story 3 - Future plugins don't have to reinvent a CC-license lookup (Priority: P2)

A developer adding a new OER plugin whose source only gives a Creative-Commons license name,
abbreviation, slug, or URL should be able to reuse one shared lookup on the base plugin class
instead of writing a sixth private copy of the same table.

**Why this priority**: This is the "what additional functions are needed in the Plugin
interface" half of the issue; it is secondary to actually completing OERCommons's own import
but is the deliverable that generalizes the fix.

**Independent Test**: Call the new shared helper directly with examples of every CC
license-string shape already used across the existing plugins (abbreviation, versioned name,
slug, URL) and confirm each resolves to the SPDX expression that plugin already produces
today.

**Acceptance Scenarios**:

1. **Given** the shared helper and a CC license string in any of the four shapes already used
   in this codebase, **When** it is called, **Then** it returns the matching SPDX expression.
2. **Given** an unrecognized license string, **When** it is called, **Then** it returns the
   input unchanged rather than raising, matching every existing plugin's fallback behavior.
3. **Given** the existing five plugins that keep their own private tables, **When** this
   helper is added, **Then** none of their behavior, tests, or tables change.

### Edge Cases

- A raw record's `license` slug isn't in the known mapping (e.g. a rare or future CC variant):
  the helper returns the original string unchanged, same as every existing plugin's fallback.
- A raw record has no `slug` at all: `source_url` stays empty rather than building a broken
  link.
- The NNTP server is unreachable when the bulk-to-NNTP step runs: the script reports the
  connection failure clearly (matching `eric/load_eric_open_records_to_nntp.py`'s existing
  `ConnectionRefusedError` handling) instead of crashing with a raw traceback.
- A batch contains one malformed record among many valid ones: only the malformed one is
  skipped (with a warning logged); the batch is not aborted.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The OERCommons plugin MUST populate `source_url` on the `EducationResource` it
  produces from the source record's `slug`, pointing at that resource's real OERCommons course
  page, when a `slug` is present.
- **FR-002**: The OERCommons plugin MUST populate `spdx_license_expression` from the source
  record's `license` field, using a normalized SPDX expression, when a `license` is present.
- **FR-003**: The OERCommons plugin MUST leave `version_url` at its empty default, since the
  source schema has no field representing a distinct "version" of a resource.
- **FR-004**: The base `OMEPlugin` class MUST gain one additive, concretely-implemented shared
  helper that normalizes a Creative Commons license identifier — in any of the abbreviation,
  versioned-name, slug, or URL shapes already used by existing plugins — into an SPDX
  expression, returning the input unchanged when it is not recognized.
- **FR-005**: Adding the helper in FR-004 MUST NOT change the behavior, tests, or private
  license tables of any plugin other than OERCommons.
- **FR-006**: The OERCommons plugin MUST use the new shared helper from FR-004 for its own
  license normalization rather than introducing another private mapping table.
- **FR-007**: The OERCommons plugin MUST provide a runnable path that takes cached/fetched
  OERCommons records, translates each into an `EducationResource` through the plugin, builds
  an NNTP article via `server/nntp_article.py`'s `make_plugin_article()`, and posts it to the
  `ome.oercommons` newsgroup.
- **FR-008**: That import path MUST skip and log (not abort on) any individual record that
  fails translation or validation.
- **FR-009**: `OERCommonsPlugin.make_metadata_card_from_url()` remains `NotImplementedError`;
  this issue's scope is the bulk/JSON import path only.
- **FR-010**: `save_resource()` and `cms_item_from_url()` (CMS write-back) are out of scope for
  this issue and MUST NOT be implemented on the OERCommons plugin as part of this change.
- **FR-011**: No new INN newsgroup is introduced by this change; the OERCommons plugin keeps
  exactly its existing `ome.oercommons` newsgroup.
- **FR-012**: `server/plugins/oercommons/README.md` MUST be completed to include the source
  API/search entry points, its sample dataset/fixture files, and a table describing the key
  plugin files, while preserving the exact generated-docs marker required by
  `.github/skills/plugin.md` and remaining registered in `server/plugins/README.md`'s toctree.
- **FR-013**: No fabricated OERCommons sample data is introduced; only data already cached in
  the repository, or freshly fetched from the live OERCommons search API and cached the same
  way `bulk_import.py` already does, may be used as fixtures.

### Key Entities

- **EducationResource**: The standardized OME metadata card (title, description, authors,
  authoring institution, subject tags, creation/modification dates, source URL, version URL,
  SPDX license expression) that every plugin's source data is translated into.
- **OERCommons search hit**: The raw `_index`/`_type`/`_id`/`_score`/`_source` record returned
  by the OERCommons search API; `_source` carries the fields (`slug`, `license`, `title`,
  `provider_name`, `keywords_names`, etc.) this plugin translates.
- **NNTP article**: The RFC 5322 email message (subject, body, two JSON enclosures) that
  carries one translated `EducationResource` plus its raw source record into the InterNetNews
  newsgroup for this plugin.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Translating the existing real OERCommons fixture produces a card where
  `source_url` and `spdx_license_expression` are both non-empty and correct for that specific
  real resource.
- **SC-002**: Running the completed OERCommons import against a real cached sample posts at
  least one real NNTP article to `ome.oercommons` that can be read back with matching content.
- **SC-003**: A CC license string in any of the four shapes already used elsewhere in this
  codebase resolves to the same SPDX expression the existing plugin using that shape already
  produces, when run through the new shared helper.
- **SC-004**: All pre-existing tests for plugins other than OERCommons continue to pass
  unmodified after the shared helper is added.
- **SC-005**: OERCommons's plugin discovery output (mimetypes, newsgroups) is unchanged in
  shape, and the total INN channel count reported by the node's test suite is unchanged.

## Assumptions

- **SPDX version default**: OERCommons's `license` field carries no version digit (e.g.
  `cc-by-nc-sa`, not `cc-by-nc-sa-3.0`), even though the live site may show a specific versioned
  license (confirmed for the fixture resource: the live page shows CC BY-NC-SA 3.0). Matching
  every other plugin in this codebase that defaults an unversioned/abbreviated CC identifier,
  this work normalizes unversioned slugs to the `-4.0` SPDX suffix as the best available
  default, not a fabricated exact match to any specific resource's actual license version.
- **`source_url` construction**: OERCommons course-type resources are served at
  `https://oercommons.org/courses/<slug>`; this was confirmed live (via a web fetch of the
  exact fixture's slug, which resolved to the real, matching resource page) rather than
  assumed from documentation, since OERCommons has no public API documentation describing
  permalink structure.
- **`version_url` stays empty**: the OERCommons search API schema has no field representing a
  distinct snapshot/revision of a resource, so there is nothing non-fabricated to put there.
- **Shared helper location and shape**: the new CC-license normalizer is added to
  `server/plugins/ome_plugin.py` as a concretely-implemented method on `OMEPlugin` (not an
  abstract requirement), so it is purely additive and every existing plugin subclass compiles
  and behaves exactly as before without any changes to them.
- **Migrating other plugins is out of scope**: `oapen_books`, `open_education_network`,
  `pressbooks`, `libretexts`, and `dspace` keep their own private license tables in this
  change; moving them onto the shared helper is left as a follow-up.
- **`make_metadata_card_from_url` and CMS write-back are out of scope**: consistent with how
  `eric` and `whg` already leave `make_metadata_card_from_url` unimplemented, and how
  `save_resource`/`cms_item_from_url` are a separate "publish into a CMS" concern implemented
  only by `dspace` today.
- **No new newsgroup**: this change does not add any newsgroup beyond OERCommons's existing
  `ome.oercommons`, so newsgroup/channel-count assertions elsewhere in the test suite are not
  expected to need updates (to be confirmed, not assumed, during implementation).
