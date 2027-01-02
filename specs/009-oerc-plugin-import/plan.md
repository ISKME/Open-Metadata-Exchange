# Implementation Plan: Complete the OERCommons plugin import workflow

**Branch**: `feat/240-oerc-plugin-import` | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/009-oerc-plugin-import/spec.md`

## Summary

`server/plugins/oercommons/` has every required file but two real gaps: (1) the translated
`EducationResource` never gets `source_url` or `spdx_license_expression` even though the raw
record has a `slug` and `license`, and (2) nothing turns a bulk-imported batch into posted NNTP
articles. Fix both directly in the plugin, and add one additive, concretely-implemented
CC-license→SPDX helper to the shared `OMEPlugin` base class so OERCommons (and future plugins)
don't need a sixth private license table — without touching the five existing plugins that
already have their own.

## Technical Context

**Language/Version**: Python 3.13+ (PEP 723 inline scripts, per every existing plugin file)

**Primary Dependencies**: `pydantic` (existing models), `httpx2` (existing `bulk_import.py`),
`pynntp` (`nntp.NNTPClient`, already a project dependency used by
`eric/load_eric_open_records_to_nntp.py`)

**Storage**: Local JSON cache files under `server/plugins/oercommons/` (existing pattern); INN
(NNTP) is the actual publish target, reached via `NNTP_SERVER`/port 119 per
`tests/conftest.py`'s existing convention

**Testing**: `pytest`, run via the project's containerized-pytest recipe in CONTRIBUTING.md;
existing `tests/test_oercommons_bulk_import.py` and `tests/test_nntp_article.py` extended,
plus (per Constitution IV) any new test that needs `NNTP_SERVER` skips cleanly without it

**Target Platform**: Linux server (existing Docker Compose stack: NNTP + FastAPI + frontend)

**Project Type**: Plugin module inside an existing single-project backend
(`server/plugins/oercommons/`) plus one additive method on `server/plugins/ome_plugin.py`

**Performance Goals**: N/A — batch/offline import tooling, not a request-path feature; no new
FastAPI route is added

**Constraints**: Must not change the behavior, tests, or newsgroup/channel count of any other
plugin; must not fabricate source data; must not require changes to shared NNTP/INN peering
code or the metadata card schema itself (only an additive helper method)

**Scale/Scope**: One plugin directory (`server/plugins/oercommons/`), one additive method on
one shared file (`server/plugins/ome_plugin.py`), their README/test counterparts

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Principle I (Plugin-Isolated Source Integrations)** — PASS. The import-completion work
  stays inside `server/plugins/oercommons/`. The one piece of genuinely shared behavior (CC
  license → SPDX normalization, needed because it's already duplicated five times across
  plugins) is factored into `server/plugins/ome_plugin.py` rather than reached into from one
  plugin into another's private table, which is exactly what this principle requires instead
  of copy-pasting a sixth table.
- **Principle II (Event loop never blocks on INN/plugin I/O)** — N/A/PASS. This feature adds no
  FastAPI route. The bulk-import-to-NNTP script is an offline/batch tool invoked directly
  (like `eric/load_eric_open_records_to_nntp.py`), not something the event loop calls.
- **Principle III (Thread-safety verified)** — PASS. No new module-level mutable shared state
  is introduced; the new `OMEPlugin` method is a pure function over its argument (a
  `MappingProxyType` table lookup), same shape as the existing per-plugin license tables.
- **Principle IV (Tests declare real dependencies)** — PASS, with a concrete consequence: any
  new test that actually posts to/reads from NNTP must depend on `NNTP_SERVER` via the
  existing `tests/conftest.py` fixtures and skip cleanly without it, exactly like existing INN
  tests. Pure translation-logic tests (license/source_url mapping) need no service and must
  pass under plain `uv run pytest`.
- **Principle V (Frontend gates)** — N/A. No frontend files are touched.

No violations requiring justification. Complexity Tracking table is not needed.

## Project Structure

### Documentation (this feature)

```text
specs/009-oerc-plugin-import/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output (plugin interface contract)
└── tasks.md             # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
server/
├── plugins/
│   ├── ome_plugin.py                       # + one additive method: license_to_spdx()
│   └── oercommons/
│       ├── plugin.py                       # make_metadata_card_from_json(): + source_url,
│       │                                    #   spdx_license_expression
│       ├── bulk_import.py                  # + translate-and-post-to-NNTP path
│       ├── load_oercommons_records_to_nntp.py   # NEW: mirrors eric's load script, but
│       │                                    #   posts translated EducationResource cards via
│       │                                    #   make_plugin_article(), not raw records
│       └── README.md                       # completed: API URLs, fixtures, files table
└── nntp_article.py                          # unchanged; make_plugin_article() is consumed,
                                              #   not modified

tests/
├── test_oercommons_bulk_import.py           # + source_url / spdx_license_expression cases
├── test_ome_plugin.py or test_oercommons_*   # NEW or extended: license_to_spdx() cases
└── test_ome_node.py                         # unchanged (no new newsgroup); confirmed, not
                                              #   assumed, during implementation
```

**Structure Decision**: Single-project layout already used by this repository. All production
code changes stay inside the existing `server/plugins/oercommons/` plugin directory plus one
additive method on the existing shared `server/plugins/ome_plugin.py` base class — no new
top-level project, service, or directory is introduced.

## Complexity Tracking

*No Constitution Check violations — table not needed.*
