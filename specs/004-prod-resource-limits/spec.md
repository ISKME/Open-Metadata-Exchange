# Feature Specification: Resource limits on production compose services

**Feature Branch**: `004-prod-resource-limits`
**Created**: 2027-01-01
**Status**: Draft
**Input**: Upstream issue ISKME/Open-Metadata-Exchange#423

## Problem Statement

Issue #423 raised three concerns about running a node from `docker-compose.yml` "as shipped":
`fastapi dev` auto-reload, read-write source mounts, and no resource limits on any service.
`deploy/compose.yaml` — the file real operators actually run in production — already resolves
the first two:

- It starts the API with `fastapi run`, not `fastapi dev`.
- It pulls pre-built images (`${OME_REGISTRY:-ghcr.io/odisee-ome-2627}/ome-*`) and mounts
  nothing read-write from the source; there is no source to mount.

This is verified by the repo's own existing `tests/test_deploy_compose.py`
(`test_api_runs_in_production_mode_and_is_not_published`, `test_only_published_images`), both
of which passed before this change touched anything.

The one real gap: no service in `deploy/compose.yaml` set `mem_limit`, `cpus`, or
`pids_limit`, which matters when a node shares a host with other workloads.

## User Scenario & Testing (mandatory)

### Primary Scenario (Priority: P1)

An operator running a node on a shared host wants one misbehaving container (the API under a
bad request, INN under a peer flood, a compromised process) unable to starve the others of
memory, CPU, or process slots.

**Independent Test**: `docker compose -f deploy/compose.yaml config` shows `mem_limit`,
`cpus`, and `pids_limit` resolved as real numeric values for every service.

**Acceptance Scenarios**:

1. **Given** `deploy/compose.yaml`, **When** `docker compose config` resolves it, **Then**
   every service has positive `mem_limit`, `cpus`, and `pids_limit`.
2. **Given** the existing `test_deploy_compose.py` suite, **When** run after this change,
   **Then** all prior tests (production command, no `build` key, published-images-only) still
   pass unchanged, plus a new test asserting the limits.

### Edge Cases

- `docker-compose.yml` (development) is intentionally left without new limits: a blanket clamp
  there risks breaking local dev (Postgres, Solr, DSpace, image rebuilds) across contributors'
  different machines, for a concern ("shared hosts") that's specifically about production.

## Requirements (mandatory)

### Functional Requirements

- **FR-001**: Every service in `deploy/compose.yaml` MUST set `mem_limit`, `cpus`, and
  `pids_limit` as Compose-Spec top-level keys (confirmed this repo uses that form — neither
  compose file has a `deploy:` block, so the Swarm-only `deploy.resources` form does not apply
  here).
- **FR-002**: Limits MUST be sized per service role, not one blanket number copy-pasted
  everywhere: `nntp-server` and `fastapi-server` are the heaviest (most memory/CPU/forked
  processes); `nntp-tls` and `imls-react` are lighter; the `nntp-net` pause container, which
  only holds the network namespace, gets the lightest allowance of all.
- **FR-003**: `docker-compose.yml` (development) is explicitly out of scope for this change.

## Success Criteria (mandatory)

### Measurable Outcomes

- **SC-001**: `uv run pytest tests/test_deploy_compose.py -v` — 14/14 passing, including the
  new `test_every_service_has_resource_limits`.
- **SC-002**: `docker compose -f deploy/compose.yaml config` (and `--profile autoupdate
  config`) fully resolve with real Docker/Compose, confirming the new keys are accepted and
  not silently dropped.
- **SC-003**: `pre-commit` is clean on `deploy/compose.yaml`, `INSTALL.md`, and
  `tests/test_deploy_compose.py`.

## Assumptions

- The issue's `fastapi dev` / read-write-mount concerns are already resolved in
  `deploy/compose.yaml` and are out of scope for new work here — documented above with test
  evidence (existing, passing tests), not just assertion.
- `deploy/compose.yaml` has no database service of its own (confirmed in INSTALL.md: "has no
  database yet"), so there is no DB-sized resource allowance to pick in this change.
