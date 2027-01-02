# Data Model: Complete the OERCommons plugin import workflow

No new persistent entities or schema changes. This feature only completes field-mapping
between two existing shapes and adds one shared helper; it is documented here for traceability
against the feature spec's Key Entities.

## EducationResource (existing — `server/plugins/ome_plugin.py`)

Fields touched by this change (all already exist on the Pydantic model; no new fields are
added):

| Field | Before | After |
|---|---|---|
| `source_url` | always `""` for OERCommons | `https://oercommons.org/courses/<slug>` when `_source.slug` is present, else `""` |
| `spdx_license_expression` | always `""` for OERCommons | normalized SPDX id from `_source.license` via the new shared helper, else `""` |
| `version_url` | always `""` for OERCommons | unchanged — stays `""` (no source field represents a version) |

All other fields (`title`, `description`, `authors`, `authoring_institution`, `subject_tags`,
`creation_date`, `last_modified_date`) are unchanged; they are already correctly mapped today.

## OERCommons search hit `FieldSource` (existing — `oercommons_models.py`)

Fields newly *read* by the plugin (already present on the generated Pydantic model; no schema
changes):

- `slug: str` — used to build `source_url`.
- `license: str` — used to derive `spdx_license_expression`.

## New shared behavior: CC license → SPDX normalization

Not a data entity, but a new pure-function capability on `OMEPlugin`:

- **Input**: a raw license identifier string, in one of: bare abbreviation (`"CC BY-NC-SA"`),
  versioned name (`"CC BY-NC-SA 4.0"`), unversioned slug (`"cc-by-nc-sa"`), or a
  `creativecommons.org` license URL.
- **Output**: an SPDX license expression string (e.g. `"CC-BY-NC-SA-4.0"`), or the original
  input unchanged if it is not recognized.
- **State**: a single module-level `MappingProxyType` lookup table (immutable, matching the
  `newsgroups`/`mimetypes` convention already used for plugin class attributes); no mutable
  state, no I/O.

## NNTP article (existing — `server/nntp_article.py`)

No schema change. The new `load_oercommons_records_to_nntp.py` script is a new *consumer* of
the existing `make_plugin_article()` function and the existing `EmailMessage`-based article
shape (subject = card title, body = OME JSON, two attachments = raw + translated JSON) — it
does not change that shape.
