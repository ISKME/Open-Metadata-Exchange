# Implementation Plan: OAI-PMH responder

**Spec**: [spec.md](./spec.md) | **Issue**: #398

## Technical Context

* **Language/runtime**: Python 3.13, FastAPI, same as the rest of `server/`.
* **Primary dependencies**: stdlib `xml.etree.ElementTree` (building, not parsing
  untrusted XML — matches `server/oai_pmh.py`'s own use of `ET` for the client side),
  `pydantic` (`EducationResource`), `nntp` (`NNTPTemporaryError`).
* **Storage**: none new. Reads INN (via `server/ome_node.py`) exactly like the existing
  routes; no node-database involvement (OAI-PMH harvesting needs no subscription/save
  state).
* **Testing**: `pytest` + `fastapi.testclient.TestClient`, following `tests/test_search.py`
  and `tests/test_resource_page.py`'s route-level, monkeypatch-heavy style — not the
  fake-HTTP-fetch style of `tests/test_oai_pmh.py`, because this side has no HTTP of its
  own to fake: INN is what is faked, the same way every other route test fakes it.
* **Target platform**: same Docker/Linux server and `uv`-run local dev this project
  already targets; no new platform dependency.
* **Project type**: single FastAPI backend (`server/`) plus a new, narrowly-scoped module.

## Constitution Check — event-loop-blocking rule

This repository enforces, via `tests/test_blocking_calls.py`, that **a FastAPI route
handler must never block the event loop on INN or on synchronous DB-pool work directly**;
it must hand that off to a worker thread, exactly like the existing routes:

```python
# server/main.py, existing routes
found = await asyncio.to_thread(search_resources, params)  # get_resources
page = post_to_page(await read_post(channel, article))  # get_resource
```

This PR's new route follows the same shape. `server/oai_pmh_responder.py`'s
`build_response(base_url, params)` is a **plain, synchronous** function: it is the one
thing in this module that touches INN (via `ome_node.get_post`/`channel_summary` and
`utils.get_channels_on_this_node`/`readable_posts`, all themselves synchronous, exactly
like `utils.search_resources` already is). The route in `server/main.py` is:

```python
@app.get("/oai")
async def oai_pmh(request: Request) -> Response:
    base_url = str(request.url).partition("?")[0]
    params = dict(request.query_params)
    xml = await asyncio.to_thread(oai_pmh_responder.build_response, base_url, params)
    return Response(content=xml, media_type=OAI_PMH_MEDIA_TYPE)
```

No INN call, no synchronous lookup, happens directly inside the `async def`. This is
verified, not just asserted: `tests/test_blocking_calls.py` gained a third
parametrized case,
`("/oai?verb=Identify", oai_pmh_responder, "build_response")`, which monkeypatches
`oai_pmh_responder.build_response` to record whether it ran on the event loop (it must
not) before raising, the same mechanism the two pre-existing routes are checked with.
All three pass.

`ListRecords`/`ListIdentifiers` can read many articles of a channel (no pagination, see
spec.md Assumptions) — still fine under this rule, because the whole, possibly-slow
`build_response` call runs in the thread pool, not on the loop; it only means one such
request can take longer wall-clock time, not that it blocks other requests.

## Project Structure

```
server/
  oai_pmh.py                 # existing: OAI-PMH CLIENT (DSpace/QUBES bulk-import read)
  oai_pmh_responder.py        # NEW: OAI-PMH RESPONDER (this node answers a harvester)
  main.py                     # +1 route: GET /oai (dispatches into oai_pmh_responder)
  utils.py                    # unchanged; reused: get_channels_on_this_node,
                               # readable_posts, get_all_posts, card_of, card_from_headers
  ome_node.py                 # unchanged; reused: get_post, channel_summary, is_missing,
                               # plugin
  plugins/ome_plugin.py        # unchanged; reused: EducationResource (the card schema)
tests/
  test_oai_pmh.py             # existing client tests, unmodified, still green
  test_oai_pmh_responder.py    # NEW: route-level tests of the responder (TestClient)
  test_blocking_calls.py       # +1 parametrized case for GET /oai
specs/007-oai-pmh-responder/
  spec.md
  plan.md
  tasks.md
```

### Structure Decision

One new module (`server/oai_pmh_responder.py`), one new route in the existing
`server/main.py` (not a new router file — this project keeps all routes in one
`main.py` already, see its existing six routes), one new test file. No change to
`server/oai_pmh.py`, `server/schemas.py`, `server/utils.py`, or `server/ome_node.py`:
everything this feature needs from them already exists and is reused as-is.

### Design decisions, and why

* **Route path `GET /oai`, not `/api/imls/v2/oai`.** This app's `/api/imls/v2/...` prefix
  is its own frontend-facing API (IMLS-shaped JSON responses). OAI-PMH harvesters are
  configured once with a single, stable, top-level base URL per repository — DSpace uses
  `/oai/request`, arXiv `/oai2` — not a path nested under an unrelated app's own versioned
  API. A bare `/oai` is the more honest, more discoverable choice for something meant to be
  read by generic, off-the-shelf harvester software that has never heard of
  `imls/v2`.
* **One metadata format, `oai_dc`.** See spec.md Assumptions for the full rationale
  (spec compliance + generic-harvester compatibility) and what it loses (nothing — every
  `EducationResource` field maps onto some Dublin Core element; see `dc_metadata()`).
* **No resumptionToken.** See spec.md Assumptions. The alternative (a real, stateful or
  offset-encoded token) was judged to add real complexity — stable ordering across
  requests, a token format, `badResumptionToken` handling for an expired one — disproportionate
  to this first, mergeable implementation, given `server/oai_pmh.py`'s own client already
  tolerates a single-page answer correctly (`list_records()` simply stops when no token is
  present). Flagged explicitly as a known limitation rather than silently truncating.
* **`earliestDatestamp` reads only each channel's first article**, not a full scan, so
  `Identify` — plausibly the first, and most frequent, call a harvester makes — stays
  cheap even on a channel with many articles, reusing `channel_summary().first_article`
  exactly as the rest of this codebase already does for channel metadata.
* **`repositoryIdentifier` derives from the request's own host** (`urlsplit(base_url)
  .hostname`), not a new environment variable or config field. This avoids adding a new
  piece of required node configuration for a feature that can derive a perfectly
  serviceable, stable identifier from something every node already has.
