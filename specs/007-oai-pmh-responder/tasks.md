# Tasks: OAI-PMH responder

**Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

## Phase 1 — Module and shared helpers

- [X] T001 Create `server/oai_pmh_responder.py`: constants (`OAI_NS`, `OAI_ID_NS`,
      `OAI_DC_NS`, `DC_NS`, `METADATA_PREFIX`, `GRANULARITY`, `DATESTAMP_FORMAT`,
      `DELETED_RECORD_POLICY`), `OAIPMHRequestError`, and the identifier helpers
      (`repository_identifier`, `oai_identifier`, `parse_identifier`).
- [X] T002 `fetch_post()`: `ome_node.get_post` wrapped so a missing/cancelled article
      (`nntp.NNTPTemporaryError`, `ome_node.is_missing`) becomes `idDoesNotExist`
      (reusing `ID_DOES_NOT_EXIST`/`NO_RECORDS_MATCH` from `server/oai_pmh.py` rather than
      redeclaring the same OAI-PMH error codes twice).
- [X] T003 `card_for()`: reuse `utils.card_of`/`utils.card_from_headers` (the same
      fallback `utils.post_to_page` already uses) so a card this version cannot parse
      still answers with the article's headers instead of failing the whole request.
- [X] T004 `dc_metadata()`: map `EducationResource` onto `oai_dc` (`dc:title`,
      `dc:creator`×authors, `dc:subject`×subject_tags, `dc:publisher`, `dc:date`,
      `dc:identifier`, `dc:relation`, `dc:rights`).
- [X] T005 `header_element()`/`record_element()`: the shared `<header>`/`<record>` shape
      `GetRecord`, `ListRecords` and `ListIdentifiers` all reuse.

## Phase 2 — One function per verb

- [X] T006 `Identify`: `identify()` + `earliest_datestamp()` (cheap: first article per
      channel, not a full scan — see plan.md).
- [X] T007 `ListMetadataFormats`: `list_metadata_formats()`, including the
      `identifier`-present-but-unknown → `idDoesNotExist` case.
- [X] T008 `GetRecord`: `get_record()` + `require_known_format()` (shared with
      `ListRecords`/`ListIdentifiers` for the `cannotDisseminateFormat` check).
- [X] T009 `ListSets`: `list_sets()`, from `utils.get_channels_on_this_node()`, with
      `noSetHierarchy` when this node has no channel.
- [X] T010 `ListRecords`/`ListIdentifiers`: `channel_posts()` (`set` → one channel, else
      every channel, via `utils.readable_posts`), `in_range()` (`from`/`until`),
      `parse_oai_date()` (both OAI-PMH granularities), and `list_records()` producing
      either verb's element from the same matches, `noRecordsMatch` when empty,
      `badResumptionToken` for any incoming token (see spec.md Assumptions).
- [X] T011 `dispatch()` + `request_element()` + `build_response()`: the verb switch, the
      `<request>` echo (verb + arguments only when the verb itself is one of the six —
      see plan.md's documented simplification), and the full XML envelope, where every
      failure becomes `<error>` inside an HTTP 200, never an HTTP error status.

## Phase 3 — Wiring

- [X] T012 `server/main.py`: import `oai_pmh_responder`, add `GET /oai` before the
      `app.mount("/", StaticFiles(...))` line (mount order matters — see existing routes),
      running `build_response` via `asyncio.to_thread` per the Constitution Check.

## Phase 4 — Tests

- [X] T013 `tests/test_oai_pmh_responder.py`: one `TestClient`-based test per Acceptance
      Scenario in spec.md (Identify incl. `earliestDatestamp`, ListMetadataFormats,
      GetRecord incl. unknown id / wrong prefix / wrong repository / cancelled article,
      ListRecords incl. set filter / date filter / empty result / missing prefix /
      resumptionToken rejection, ListIdentifiers has no metadata, ListSets incl. no
      channel, bad/missing verb, the `<request>` echo rule).
- [X] T014 `tests/test_blocking_calls.py`: add `("/oai?verb=Identify",
      oai_pmh_responder, "build_response")` to `ROUTES`.

## Phase 5 — Validation

- [X] T015 `uv sync --group dev`.
- [X] T016 `uv run pytest tests/test_oai_pmh_responder.py tests/test_oai_pmh.py
      tests/test_blocking_calls.py -v` inside the project's own `nntp-server`/`fastapi`
      Docker images on the compose network, per CONTRIBUTING.md's Mac recipe (with the
      compose network's subnet remapped locally via an untracked
      `docker-compose.override.yml`, deleted before committing — see spec.md's sandbox
      note) — **36 passed**.
- [X] T017 Same three files under `--iterations=8 --parallel-threads=auto
      --ignore-gil-enabled` — **36 passed**.
- [X] T018 `pre-commit run --files server/main.py server/oai_pmh_responder.py
      tests/test_blocking_calls.py tests/test_oai_pmh_responder.py` — all hooks pass
      (after fixing: a too-long line, an `S105` false positive on the
      `badResumptionToken` string constant, an `S314` on the test's own
      `ET.fromstring` of this route's own XML).
- [X] T019 Full `uv run pytest -q` run noted for context: 31 pre-existing failures in
      files this change does not touch (`tests/test_ome_node.py`,
      `tests/test_unknown_channel.py`, `tests/test_seed_dspace.py`, one case in
      `tests/test_resource_page.py`), all `480 Authentication required` from INN — an
      auth mismatch between `config.json.example` and this ad hoc local Docker setup,
      not a regression from this PR (see spec.md's sandbox note for the full
      explanation). Not something this PR fixes.
