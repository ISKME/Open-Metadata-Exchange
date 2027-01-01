# Tasks: Surface the OAI-PMH responder in the frontend for harvester discovery

**Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

## Phase 1 — Setup

- [ ] T001 Add the route constant `harvesting: '/harvesting'` to
      `frontend/src/shared/config/routes/paths.ts`.

## Phase 2 — Foundational (shared by both user stories)

- [ ] T002 Create `frontend/src/shared/testing/oaiPmhFixtures.ts`: two literal XML strings,
      one valid `Identify` response and one valid `ListSets` response, shaped exactly like
      `server/oai_pmh_responder.py`'s `identify()`/`list_sets()` output (reuse the existing
      backend test fixtures in `tests/test_oai_pmh_responder.py` as the source of truth for
      the exact element names/namespaces, not a hand-guessed shape).
- [ ] T003 Create `frontend/src/entities/repository/model/repositoryInfo.ts`: a
      `parseIdentify(xml: string): RepositoryIdentity` and
      `parseListSets(xml: string): RepositorySet[]` pair, each using `DOMParser` (namespace
      `http://www.openarchives.org/OAI/2.0/`) and returning plain typed objects
      (`RepositoryIdentity = { repositoryName, baseUrl, protocolVersion, adminEmail,
      earliestDatestamp }`, `RepositorySet = { setSpec, setName }`), with a thrown, typed
      error (not a silent empty object) when the document carries an OAI-PMH `<error>`
      element or fails to parse at all — this is what FR-004's error state renders from.
- [ ] T004 Create `frontend/src/entities/repository/api/useRepositoryInfo.ts`: one
      `useQuery` (matching `entities/channel/api/useChannels.ts`'s shape) that fetches
      `${apiBaseUrl}/oai?verb=Identify` and `${apiBaseUrl}/oai?verb=ListSets` (two requests,
      not one — `Identify` and `ListSets` are independent OAI-PMH verbs with independent
      failure modes per spec.md Edge Cases), parses each with T003's functions, and returns
      `{ identity, sets }`; a failure of either request surfaces as the query's own error,
      not a partial/undefined result.

## Phase 3 — User Story 1: Discover that this node is OAI-PMH harvestable (P1)

**Goal**: A visitor can load a page and read this node's OAI-PMH base URL, repository name
and admin contact, sourced from `Identify`.

- [ ] T005 [P] [US1] Create `frontend/src/pages/Harvesting/HarvestingPage.tsx`: reuse
      `StatementPage`/`StatementSection` from `frontend/src/pages/Statements/StatementPage.tsx`
      for layout consistency with `AccessibilityPage`/`PrivacyPage`; render `useRepositoryInfo`'s
      `identity` (repository name, base URL as a clickable `Link`, protocol version, admin
      email, earliest datestamp) in a loading / error / loaded state.
- [ ] T006 [US1] Register the route in `frontend/src/app/router.tsx`:
      `routes.harvesting` → `HarvestingPage`.
- [ ] T007 [US1] Add a link to `routes.harvesting` in `frontend/src/app/layout/SiteFooter.tsx`,
      next to the existing `Accessibility`/`Privacy` links.
- [ ] T008 [P] [US1] `frontend/src/pages/Harvesting/HarvestingPage.test.tsx`: loading state,
      a successful `Identify` fixture rendering the expected fields and a clickable base-URL
      link, and a failed/malformed `Identify` response (mocked `fetch` rejection and a mocked
      OAI-PMH `<error>` body) rendering the distinct error state from FR-004 — not a blank
      page, matching `Statements.test.tsx`'s existing assertion style.

## Phase 4 — User Story 2: List the sets (channels) a harvester can request (P2)

**Goal**: The same page also lists every `ListSets` entry, independent of the existing
channel-list API.

- [ ] T009 [US2] Extend `HarvestingPage.tsx` (T005) with a sets section: one row per
      `RepositorySet` (`setSpec`, `setName`), and a distinct, non-error empty state when
      `sets` is an empty array (FR-005) — not the same visual as the error state from T005.
- [ ] T010 [US2] Extend `HarvestingPage.test.tsx` (T008): a multi-set fixture renders the
      expected count and names (SC-002), and a zero-set fixture renders the empty state, not
      an error.

## Phase 5 — Polish / Validation

- [ ] T011 Confirm no pre-existing test or source file under `entities/channel`,
      `entities/resource`, `features/SubscribeChannel`, `features/SaveResource`, or any
      existing page, changed — `git diff --stat` against this branch's base should show only
      the files this plan lists (SC-003).
- [ ] T012 `cd frontend && npm run typecheck && npm run lint:ts && npm run format:check &&
      npm run unit` — all green (Constitution Principle V).
- [ ] T013 `cd frontend && npm audit --audit-level=high` — no new advisory (no new
      dependency was added; this should be a no-op, run anyway per Principle V).
- [ ] T014 `pre-commit run --files` (the full list of files this feature touched) — all
      hooks pass.

## Dependencies & Execution Order

- Phase 1 → Phase 2 → Phase 3 (US1, P1) → Phase 4 (US2, P2) → Phase 5.
- T002–T004 (Phase 2) block every task in Phase 3 and Phase 4: both user stories read from
  the same `useRepositoryInfo` hook and the same fixtures.
- US1 (Phase 3) is independently shippable on its own — it is the MVP per spec.md's
  prioritization; US2 (Phase 4) only adds to the same page and can follow in the same PR or a
  fast-follow one.
- T005/T008 are marked [P]: `HarvestingPage.tsx` and `HarvestingPage.test.tsx` are new files
  with no dependency on one another's completion order, only on T002–T004 already existing.
