# Feature Specification: OAI-PMH responder

**Feature branch**: `feat/398-oai-pmh-responder`
**Issue**: [ISKME/Open-Metadata-Exchange#398](https://github.com/ISKME/Open-Metadata-Exchange/issues/398)
**Status**: Draft

## Problem Statement

Open Metadata Exchange (OME) already reads other OAI-PMH repositories: `server/oai_pmh.py`
is a small client several plugins use to bulk-import from DSpace and QUBES repositories.
Issue #398 asks for the opposite direction: this node must **answer** OAI-PMH 2.0 requests
with its *own* cards, so a general-purpose OAI-PMH harvester (the kind any library or
aggregator already runs) can pull OME's metadata out without speaking OME's own
`/api/imls/v2/...` JSON API at all.

The issue asks two explicit questions:

1. *Could our frontend directly read OAI-PMH?* — Out of scope here; this is issue #399,
   a deliberate follow-on that depends on this responder existing first. See Assumptions.
2. *Could we build plugins faster by gathering data via OAI-PMH?* — Yes, in principle: a
   plugin could harvest one OME node's cards via this endpoint with the very client
   (`server/oai_pmh.py`) that already exists for DSpace/QUBES, once this responder exists.
   This spec does not build such a plugin; it only makes that possible.

## Primary Scenario

**Given** an external OAI-PMH harvester configured with this node's base URL
(`https://<node>/oai`)
**When** it sends `?verb=Identify`
**Then** it gets a 200 OK, `application/xml` answer naming this node's repository, its
base URL, protocol version 2.0, its `deletedRecord` policy, its granularity, and a
stable `repositoryIdentifier` it can use to build `oai:<repositoryIdentifier>:...` ids.

**When** it then sends `?verb=ListMetadataFormats`
**Then** it gets the one format this node disseminates, `oai_dc`.

**When** it then sends `?verb=ListRecords&metadataPrefix=oai_dc` (optionally with `set` or
`from`/`until`)
**Then** it gets every card this node can read, matching any `set`/date filter, each as an
OAI-PMH `<record>` with a `<header>` (OAI identifier, datestamp, `setSpec`) and
`<metadata>` mapped to Dublin Core.

**When** it then sends `?verb=GetRecord&identifier=<id>&metadataPrefix=oai_dc` for one
identifier out of a `ListRecords`/`ListIdentifiers` answer
**Then** it gets that one record back, the same shape as inside `ListRecords`.

## Acceptance Scenarios

1. **Identify** — Given this node is running, when a client requests `verb=Identify`,
   then the answer's `<Identify>` element names `repositoryName`, `baseURL`,
   `protocolVersion=2.0`, `adminEmail`, `earliestDatestamp`, `deletedRecord=no`,
   `granularity=YYYY-MM-DDThh:mm:ssZ`, and a `description/oai-identifier` block with a
   `repositoryIdentifier`.
2. **ListMetadataFormats** — Given this node is running, when a client requests
   `verb=ListMetadataFormats`, then the answer lists exactly one `metadataFormat`, whose
   `metadataPrefix` is `oai_dc`.
3. **ListMetadataFormats for one identifier** — Given an identifier this node cannot find,
   when a client requests `verb=ListMetadataFormats&identifier=<id>`, then the answer is
   `<error code="idDoesNotExist">`.
4. **GetRecord** — Given a channel with a readable card at article number `N`, when a
   client requests `verb=GetRecord&identifier=oai:<repo>:<channel>:N&metadataPrefix=oai_dc`,
   then the answer's `<record>` has a `<header>` with that identifier, a `datestamp`, the
   channel as `setSpec`, and a Dublin Core `<metadata>` whose fields come from the card
   (`EducationResource`): `dc:title`, `dc:creator` (one per author), `dc:subject` (one per
   subject tag), `dc:publisher`, `dc:date`, `dc:identifier`, `dc:relation`, `dc:rights`.
5. **GetRecord, unknown identifier** — Given an identifier this node has never had (wrong
   channel, wrong number, or wrong repository prefix), when a client requests it, then the
   answer is `<error code="idDoesNotExist">`.
6. **GetRecord, unsupported format** — Given any identifier, when a client requests
   `metadataPrefix` other than `oai_dc`, then the answer is
   `<error code="cannotDisseminateFormat">`.
7. **ListRecords filtered by set** — Given two channels with cards, when a client requests
   `verb=ListRecords&metadataPrefix=oai_dc&set=<channel>`, then only that channel's cards
   come back.
8. **ListRecords filtered by date** — Given cards with different dates, when a client
   requests `verb=ListRecords&metadataPrefix=oai_dc&from=...&until=...`, then only cards
   whose date falls in that (inclusive) range come back.
9. **ListRecords, nothing matches** — Given a `set`/`from`/`until` combination that matches
   no card, when a client requests it, then the answer is `<error code="noRecordsMatch">`.
10. **ListIdentifiers** — Given the same inputs as scenario 7/8, when a client requests
    `verb=ListIdentifiers` instead of `ListRecords`, then the answer has the same
    `<header>` elements but no `<metadata>`.
11. **ListSets** — Given this node has channels, when a client requests `verb=ListSets`,
    then the answer lists one `<set>` per channel, `setSpec` = the channel slug, `setName`
    = its description.
12. **Unknown or missing verb** — Given any request whose `verb` is missing or not one of
    the six OAI-PMH verbs, when a client sends it, then the answer is
    `<error code="badVerb">`, with HTTP 200 (not a 4xx/5xx), per the OAI-PMH spec's rule
    that protocol errors are communicated in the XML body, not the transport status.

## Edge Cases

* **Deleted/cancelled records** — OME has no soft-delete state for an article: a
  cancelled article simply stops answering on INN (423 No such article). This responder
  therefore declares `deletedRecord=no` in `Identify` (the simplest honest policy: "does
  not track deletions"), and `GetRecord`/`ListMetadataFormats` for a now-missing article
  answer `idDoesNotExist`, the same as an identifier that never existed. It does **not**
  synthesize a `<header status="deleted">` the way a `deletedRecord=transient`/`persistent`
  repository would, because OME has no record of what used to be there.
* **Malformed/unknown verb** — see Acceptance Scenario 12. Covered by
  `tests/test_oai_pmh_responder.py::test_unknown_verb_is_bad_verb` and
  `::test_missing_verb_is_bad_verb`.
* **Unknown `set`** — OAI-PMH 2.0 defines no "no such set" error; this responder treats an
  unknown `set` the same as a channel with zero matching cards, which becomes
  `noRecordsMatch` like any other empty result (see `test_list_records_filters_by_set`).
* **Cross-repository identifier** — An identifier naming a different `repositoryIdentifier`
  (for example harvested from another OME node and mistakenly sent to this one) answers
  `idDoesNotExist` rather than attempting to parse it as a local one (`test_get_record_
  wrong_repository_is_id_does_not_exist`).
* **A `resumptionToken` from a client** — see Assumptions: this responder never emits one,
  so one arriving is necessarily stale/foreign and answers `badResumptionToken`.

## Functional Requirements

* **FR-1**: The system MUST expose one route, `GET /oai`, dispatching on the `verb` query
  parameter to Identify, ListMetadataFormats, GetRecord, ListRecords, ListIdentifiers, or
  ListSets.
* **FR-2**: Every answer MUST be `application/xml`, HTTP 200, whether it succeeds or
  reports a protocol-level OAI-PMH error (`<error code="...">`).
* **FR-3**: `Identify` MUST report this node's repository name, base URL, protocol version
  `2.0`, admin email, earliest datestamp it can find, `deletedRecord=no`, granularity
  `YYYY-MM-DDThh:mm:ssZ`, and an `oai-identifier` description block.
* **FR-4**: `ListMetadataFormats` MUST report `oai_dc` as the one metadata format this node
  disseminates, derived field-by-field from the card (`EducationResource`) this node
  already serializes elsewhere (`server/utils.py:card_of`/`card_from_headers`).
* **FR-5**: `GetRecord` MUST resolve an `oai:<repositoryIdentifier>:<channel>:<number>`
  identifier to one article via INN, and answer `idDoesNotExist` when it cannot.
* **FR-6**: `ListRecords`/`ListIdentifiers` MUST support an optional `set` (one OME
  channel) and optional `from`/`until` (inclusive date range, either OAI-PMH granularity),
  and MUST answer `noRecordsMatch` when nothing matches.
* **FR-7**: `ListSets` MUST list every `ome.*` channel this node can see, as in
  `server/utils.py:get_channels_on_this_node`.
* **FR-8**: Any request whose `verb` is missing or unrecognized MUST answer `badVerb`.
* **FR-9**: Every route handler MUST NOT block the event loop on INN or synchronous card
  lookup; see `plan.md`'s Constitution Check.

## Success Criteria

* `uv run pytest tests/test_oai_pmh_responder.py tests/test_oai_pmh.py
  tests/test_blocking_calls.py -v` — 36 passed, 0 failed (see `tasks.md` Validation).
* The same three files under
  `uv run pytest ... --iterations=8 --parallel-threads=auto --ignore-gil-enabled` — 36
  passed, confirming no event-loop or shared-state thread-safety regression.
* `pre-commit run --files server/main.py server/oai_pmh_responder.py
  tests/test_blocking_calls.py tests/test_oai_pmh_responder.py` — all hooks pass.
* `tests/test_oai_pmh.py` (the pre-existing OAI-PMH **client**) still passes unmodified,
  confirming this responder did not disturb the reader plugins depend on.

## Assumptions / Deliberately Out of Scope

* **Issue #399** ("use OAI-PMH from the frontend") is an explicit follow-on to this issue
  and is not touched here: no frontend code changed.
* **`resumptionToken` pagination** is not implemented. `ListRecords`/`ListIdentifiers`
  answer with a single, complete page (valid per OAI-PMH 2.0: a `resumptionToken` is only
  required for an *incomplete* list). A channel with very many articles is therefore read
  and returned in full on one request; a harvester sending a replayed/foreign
  `resumptionToken` gets `badResumptionToken`. A follow-up issue should add real paging
  once a channel's size makes that necessary.
* **One metadata format.** Only `oai_dc` (Dublin Core) is implemented, chosen because the
  OAI-PMH spec requires every repository to support it and a generic harvester defaults to
  asking for it. A richer, OME-native format (round-tripping every `EducationResource`
  field losslessly) is not implemented; `version_url` is folded into `dc:relation` and
  `authoring_institution` into `dc:publisher` as the closest Dublin Core fit, which loses
  no data but is a lossy *mapping* by DC's own limited vocabulary, not a missing feature.
* **`earliestDatestamp`** is computed from each channel's first article only (not a full
  scan of every article on the node), so it is correct for a normal node but could be wrong
  if a channel's numerically-first article is not in fact its oldest by date (possible only
  after an unusual manual renumbering of INN's spool, which this project does not do).
* Sandbox note: this PR's INN-backed validation ran against the project's own
  `nntp-server`/`config.json.example` image in Docker, following CONTRIBUTING.md's "all
  tests on your own machine" recipe, with the compose network's subnet remapped locally
  (172.21.0.0/24 collided with another project's Docker network already using that range
  in this sandbox — not an OME issue) via a local, untracked `docker-compose.override.yml`
  that was deleted before committing. A handful of pre-existing, unrelated tests
  (`tests/test_ome_node.py`, `tests/test_unknown_channel.py`, `tests/test_seed_dspace.py`,
  one case in `tests/test_resource_page.py`) failed with INN's `480 Authentication
  required` against `config.json.example`; this is an INN auth/fixture mismatch between
  that template config and CI's dedicated `cclauss/inn` service image
  (`.github/workflows/ci.yml`), not something this change touched or caused — none of
  those files import or reference `server/oai_pmh_responder.py`.
