# Feature Specification: Surface the OAI-PMH responder in the frontend for harvester discovery

**Feature Branch**: `008-oai-pmh-frontend`

**Created**: 2027-01-01

**Status**: Draft

**Input**: User description: "Use the OAI-PMH responder from server/oai_pmh_responder.py (issue #399) as the frontend's data source wherever that protocol's read-only, unauthenticated, per-channel listing model can serve an existing view, instead of the bespoke /api/imls/v2/* endpoints"

## Background: why this spec is narrower than the issue's literal wording

Issue #399 reads "use OAI-PMH as much as possible from the frontend," assuming #398 (`GET /oai`,
merged in #544) gives the frontend a second way to read data it already reads today. Before
writing any code, this repo's existing frontend surface was compared field-by-field against what
`server/oai_pmh_responder.py` can actually answer:

1. **No search.** `/api/imls/v2/resources/` (`frontend/src/entities/resource/model/resource.ts`)
   supports free-text search (`f.search`), channel/subject filters, and three sort orders. OAI-PMH
   has none of this — `ListRecords`/`ListIdentifiers` only filter by `set` (one channel) and an
   optional `from`/`until` date range, with no free-text or facet query at all. The search/browse
   page cannot move to OAI-PMH without adding search to the responder first, which is out of
   scope here exactly as it was out of scope for #398.
2. **Lossy detail data.** `useResourceDetail.ts` fetches `ResourcePageData`
   (`frontend/src/api/schema.d.ts`), which carries `generalSubjects`, `keywords_names`, `levels`,
   `languages`, `materialTypes`, `mediaFormats`, `license_title`, `license_image`,
   `micrositeResourceURL`, `thumbnail`, `rating`, `visits`, and a saves count, in addition to the
   fields OAI-PMH's `oai_dc` also carries (title, abstract, authors, a subject list, publisher,
   date, `source_url`, `version_url`, license). `oai_dc` (Dublin Core) cannot carry the rest: #398
   deliberately implements only `oai_dc`, not a richer OME-native format. Replacing the resource
   detail page's data source with `GetRecord` would make the page visibly lose its thumbnail,
   rating, visit count, microsite link, levels, languages and media/material type facets — a
   regression, not a parity swap.
3. **No per-user state.** OAI-PMH has no authentication or session concept. Subscribing to a
   channel (`features/SubscribeChannel`), saving a resource (`features/SaveResource`), and the
   "My Library" subscribed/saved views are all tied to a signed-in user and cannot be expressed in
   the protocol at all.
4. **No pagination for a live UI.** #398's `ListRecords`/`ListIdentifiers` answer one complete,
   unpaginated page per request (`resumptionToken` support was explicitly deferred in
   `specs/007-oai-pmh-responder/spec.md`). A channel with many articles returns its entire history
   in one response — workable for a one-shot discovery/export view, not for an interactively
   scrolled or filtered list.

What *is* a clean, lossless, already-public match: the frontend's channel/explore surface
(`useChannels.ts`, backed by `/api/imls/v2/explore-oer-exchange/`) already shows the public list of
channels on this node, and `ListSets` plus `Identify` answer exactly that same public, read-only
question — which channels exist, and what this repository is and where its machine-readable
endpoint lives — with no search, no per-user state and no pagination problem, because `ListSets`
is a single bounded list of channels, not of articles.

This spec therefore scopes #399 to: **add a repository-information surface to the frontend, backed
by the OAI-PMH responder's `Identify` and `ListSets`, that tells a human or an external harvester
that this node exposes OAI-PMH, what its base URL is, and what channels (sets) it has** — the one
part of "use OAI-PMH from the frontend" the protocol can serve today without regressing or
duplicating a feature the existing REST API already does better. Search, the resource detail page,
subscriptions and saves stay on `/api/imls/v2/*` unchanged. A follow-up issue should revisit #398
to add `resumptionToken` pagination and a richer metadata format if a future need (e.g. a bulk
export or sync view) justifies it.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Discover that this node is OAI-PMH harvestable (Priority: P1)

A librarian or repository administrator evaluating whether this OME node can be harvested by their
institution's existing OAI-PMH tooling (a common ask before adding any repository to a harvest
schedule) needs to find the base URL and confirm the repository identifies itself correctly,
without reading source code or guessing at a path.

**Why this priority**: This is the concrete, recurring real-world question #399 exists to answer
("can a generic harvester pull OME's metadata out, and from where") and requires no new backend
work beyond what #398 already merged.

**Independent Test**: Visit the frontend's new repository-information view with no authentication;
confirm it shows the OAI-PMH base URL, repository name, admin contact and protocol version sourced
from the responder's own `Identify` answer, and that the shown base URL, requested directly,
returns a valid `Identify` response.

**Acceptance Scenarios**:

1. **Given** the frontend is configured with this node's API base URL, **When** a visitor opens the
   repository-information view, **Then** it shows the OAI-PMH base URL as a copyable, clickable
   link and the repository name/admin email exactly as `Identify` answers them.
2. **Given** the OAI-PMH responder is temporarily unreachable (network error or non-2xx), **When**
   the view loads, **Then** it shows a clear error state rather than blank or stale content, and
   does not crash the rest of the page it's embedded in.

---

### User Story 2 - List the sets (channels) a harvester can request (Priority: P2)

The same librarian, having confirmed the node is harvestable, wants to see which channels (OAI-PMH
"sets") exist on this node before configuring their harvester to pull a specific one, without
needing a separate account or access to the existing search UI.

**Why this priority**: `ListSets` is the other read this spec commits to; without surfacing it next
to `Identify`, a visitor has the base URL but no way to know what to harvest, and this is
frequently a separate step from the search/explore flow already in place.

**Independent Test**: On the same view, confirm every channel `ListSets` reports (by its `setSpec`
and `setName`) is listed, and that the count matches `ListSets`'s own response for this node
independent of what `/api/imls/v2/explore-oer-exchange/` separately reports.

**Acceptance Scenarios**:

1. **Given** this node has N channels, **When** the repository-information view loads its set
   list, **Then** it renders N entries, each showing the channel's `setSpec` and `setName` from
   `ListSets`, fetched independently of the existing explore/channel-list API.
2. **Given** this node has zero channels (a fresh install), **When** the view loads, **Then** it
   shows an explicit empty state, not an error.

---

### Edge Cases

- What happens when the OAI-PMH responder answers `badVerb` or another protocol-level error (should
  not happen for `Identify`/`ListSets` with no arguments, but the client must not assume a
  well-formed response)? The view must show the same error state as a network failure rather than
  attempt to parse a malformed document.
- How does the view behave on a node with INN unreachable (the responder itself depends on INN for
  `earliestDatestamp`/`ListSets`, per `server/oai_pmh_responder.py`)? The responder answers an HTTP
  error in that case; the frontend must surface it rather than hang.
- The OAI-PMH responses are XML, not JSON, unlike every other endpoint this frontend currently
  consumes — the new client code must parse XML and must not assume the existing JSON `ApiClient`
  (`frontend/src/api/client.ts`) applies unchanged.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The frontend MUST add a repository-information view, reachable without
  authentication, that calls the backend's `GET /oai?verb=Identify` and renders
  `repositoryName`, `baseURL`, `protocolVersion`, `adminEmail` and `earliestDatestamp` from its
  response.
- **FR-002**: The same view MUST call `GET /oai?verb=ListSets` and render every `<set>`'s
  `setSpec` and `setName`.
- **FR-003**: The frontend MUST parse these two responses as OAI-PMH 2.0 XML (namespace
  `http://www.openarchives.org/OAI/2.0/`), independent of the JSON-only `ApiClient` used by every
  other existing frontend API call.
- **FR-004**: The view MUST show a distinct error state when either request fails (network error,
  non-2xx, or an OAI-PMH `<error>` element in an otherwise-200 response), and MUST NOT leave the
  page blank or crash the rest of the page it's embedded in.
- **FR-005**: The view MUST show a distinct, non-error empty state when `ListSets` reports zero
  sets.
- **FR-006**: This feature MUST NOT alter or replace any existing call to `/api/imls/v2/*` —
  search, resource detail, subscriptions and saves are explicitly out of scope, per the Background
  section above.
- **FR-007**: The base URL shown MUST be rendered as a clickable/copyable link so a visitor can
  hand it directly to external OAI-PMH harvesting software.

### Key Entities

- **Repository identity**: The node's own `Identify` answer — name, base URL, protocol version,
  admin contact, earliest datestamp, deleted-record policy, granularity. Read-only, sourced
  entirely from the existing responder; no new backend field.
- **Set (channel)**: One `setSpec`/`setName` pair from `ListSets`, one per OME channel on this
  node. Distinct from the existing frontend `Channel` entity (`frontend/src/entities/channel`):
  `ListSets` does not carry article counts, logos, descriptions or the subscribed flag the
  existing `Channel` model carries.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A visitor with no account can load the repository-information view and read this
  node's OAI-PMH base URL and repository name without consulting documentation or source code.
- **SC-002**: The set list shown matches `GET /oai?verb=ListSets`'s own count and names exactly,
  verified by an automated test comparing the rendered list against a fixture/mocked responder
  answer.
- **SC-003**: No existing page's data source changes: every pre-existing frontend test against
  `/api/imls/v2/*` passes unmodified.
- **SC-004**: The view degrades to a visible error state, not a blank page or an unhandled
  exception, when the responder is unreachable — verified by a test that mocks a failed `/oai`
  request.

## Assumptions

- This adopts interpretation 2 of the three raised in the maintainers' open question on issue
  #399 (https://github.com/ISKME/Open-Metadata-Exchange/issues/399): replace only the parts of the
  frontend that are themselves "list everything in a channel/set," not search or faceted browsing,
  and do not add new responder capability. This assumption is not yet confirmed by a maintainer;
  this spec and the PR built from it say so explicitly rather than assuming silence is agreement.
- Resource search, resource detail, subscriptions and saves are out of scope for this change — see
  Background.
- No new backend endpoint or responder capability is added; this is a frontend-only change
  consuming `GET /oai` exactly as #398/#544 left it, including its deferred `resumptionToken`
  pagination and single-metadata-format limitations.
- The repository-information view's placement (a dedicated page vs. a panel on an existing page
  such as an "About" or footer area) is a frontend design decision left to `plan.md`, not fixed
  here, since the issue did not specify one and no existing page is a clear, unambiguous home for
  it.
