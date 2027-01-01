# Implementation Plan: Surface the OAI-PMH responder in the frontend for harvester discovery

**Spec**: [spec.md](./spec.md) | **Issue**: #399

## Technical Context

* **Language/runtime**: TypeScript, React, Vite, same as the rest of `frontend/src`.
* **Primary dependencies**: no new package. The two new requests are parsed with the browser's
  built-in `DOMParser` (`new DOMParser().parseFromString(text, 'application/xml')`), matching the
  backend's own preference for a standard-library XML tool (`server/oai_pmh_responder.py` uses
  `xml.etree.ElementTree`, not a third-party XML builder) over adding a dependency like
  `fast-xml-parser` for two read-only, well-known response shapes.
* **Storage**: none. Read-only, unauthenticated, no React Query mutation — a `useQuery` read
  exactly like `useChannels.ts`'s existing pattern, just against `/oai` instead of
  `/api/imls/v2/*`.
* **Testing**: `vitest` + Testing Library, following `frontend/src/pages/Statements/Statements.test.tsx`
  for the page-level test and the existing `frontend/src/shared/testing/mockApi.ts` convention for
  mocking the fetch layer — extended with a small fixture of the two OAI-PMH XML responses
  (`Identify`, `ListSets`) rather than JSON fixtures, since this is the frontend's first XML
  consumer.
* **Target platform**: same Vite/nginx frontend container this project already ships
  (`Dockerfile-react`); no new platform dependency.
* **Project type**: existing single-page frontend (`frontend/`); this is additive (one new page,
  one new route, one new data-fetching module), no structural change.

## Constitution Check

**Principle V (Frontend Changes Ship Through the Same Gates as Backend Changes)**: this change
MUST pass `npm run typecheck`, `npm run lint:ts`, `npm run format:check`, `npm run unit`, and
`npm audit --audit-level=high` exactly like every other frontend change. No new npm dependency is
added, so `npm audit` has nothing new to flag.

**`frontend/src/api/schema.d.ts` MUST NOT be hand-edited** (Principle V): this feature adds no new
JSON endpoint and changes no existing one, so `schema.d.ts` does not change and does not need
`npm run api:types` regenerated. `GET /oai` answers XML, which an OpenAPI/JSON schema does not
usefully describe in the first place (FastAPI's route, per `specs/007-oai-pmh-responder/plan.md`,
returns a bare `Response` with `media_type=OAI_PMH_MEDIA_TYPE`, not a Pydantic response model) —
the two OAI-PMH response shapes this feature reads are instead given small, hand-written TypeScript
types in the new module itself, which is not the generated file the rule protects.

No other Core Principle (I–IV) applies: those govern plugin isolation, the backend event loop,
backend thread-safety and backend test fixtures, none of which this frontend-only change touches.

## Project Structure

```text
frontend/src/
  entities/
    repository/                       # NEW: the OAI-PMH repository-identity + set-list entity
      api/
        useRepositoryInfo.ts          # NEW: useQuery wrapping Identify + ListSets
      model/
        repositoryInfo.ts             # NEW: parses the two XML documents into typed objects
  pages/
    Harvesting/                       # NEW: the repository-information page (spec User Story 1+2)
      HarvestingPage.tsx
      HarvestingPage.test.tsx
      index.ts
  shared/
    config/routes/paths.ts            # +1 route: harvesting: '/harvesting'
  app/
    layout/SiteFooter.tsx             # +1 link, next to Accessibility/Privacy
    router.tsx                        # +1 route registration
  shared/testing/
    oaiPmhFixtures.ts                 # NEW: Identify/ListSets XML fixtures for mocking fetch
```

No existing file's data source changes: `entities/channel`, `entities/resource`,
`features/SubscribeChannel`, `features/SaveResource` and every page under `frontend/src/pages`
other than the new `Harvesting/` are untouched, per spec.md FR-006.

**Structure Decision**: a new `entities/repository` slice (matching this codebase's existing
feature-sliced layout: `entities/channel`, `entities/resource`) holds the OAI-PMH parsing and
fetch hook; a new `pages/Harvesting` page consumes it and is linked from `SiteFooter`, the same
place `Accessibility`/`Privacy` already live, since this is the same kind of infrequently-visited,
informational page as those two.
