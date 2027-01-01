# Implementation Plan: Resource limits on production compose services

**Branch**: `004-prod-resource-limits` | **Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/004-prod-resource-limits/spec.md`

## Summary

Add `mem_limit`, `cpus`, and `pids_limit` to every service in `deploy/compose.yaml`, sized
per service role, to close the one real gap left open by upstream issue #423 after confirming
(via the repo's own existing tests) that the issue's other two concerns — `fastapi dev` and
read-write source mounts — are already resolved there. Document the resulting picture in
INSTALL.md and add a regression test so the limits can't silently regress.

## Technical Context

**Language/Version**: YAML (Docker Compose Specification), Python 3.14 for the test harness
**Primary Dependencies**: Docker Compose v2 (`docker compose config`), pytest
(`tests/test_deploy_compose.py`, which shells out to `docker compose config --format json`)
**Storage**: N/A — this change touches no application data, only container resource caps
**Testing**: `uv run pytest tests/test_deploy_compose.py -v`, skipped automatically when
Docker is unavailable (`pytestmark = pytest.mark.skipif(DOCKER is None, ...)`)
**Target Platform**: Production Linux hosts running `deploy/compose.yaml` (per INSTALL.md);
explicitly not `docker-compose.yml` (local development)
**Project Type**: Infrastructure/ops config change — no application code, no new service
**Performance Goals**: N/A (resource *caps*, not a performance target)
**Constraints**: Must use Compose-Spec top-level service keys (`mem_limit`/`cpus`/
`pids_limit`), not the Swarm-only `deploy.resources` block, since this repo runs plain
`docker compose` (not Swarm) and neither compose file uses a `deploy:` block today
**Scale/Scope**: 6 services in one compose file (`nntp-net`, `nntp-server`, `nntp-tls`,
`fastapi-server`, `imls-react`, `watchtower`)

## Constitution Check

This repository has no committed constitution document (no `.specify/memory/constitution.md`
in this checkout) and no backend/event-loop architectural principles apply to this change —
it is infrastructure-only (compose YAML, docs, one test file), with no new Python runtime
code, no new endpoints, and no concurrency surface. No constitution gate applies; none is
claimed as satisfied or violated.

## Project Structure

### Documentation (this feature)

```
specs/004-prod-resource-limits/
├── spec.md
├── plan.md
└── tasks.md
```

### Source Code (repository root)

The change touches exactly three existing files, no new modules:

```
deploy/compose.yaml            # production compose file: add mem_limit/cpus/pids_limit
INSTALL.md                     # note near the deploy/compose.yaml introduction
tests/test_deploy_compose.py   # existing test harness: add one regression test
```

**Structure Decision**: No new structure. This is a targeted edit to one existing compose
file, its documentation, and its existing pytest harness — there is no frontend/backend split
or new module to place.
