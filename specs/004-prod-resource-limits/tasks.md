# Tasks: Resource limits on production compose services

**Input**: Design documents from `specs/004-prod-resource-limits/`
**Prerequisites**: plan.md, spec.md

All tasks below are marked `[X]` because this file documents work already completed and
merged into this branch (PR #540), not a forward-looking backlog.

## Phase 1: Implementation

- [X] T001 Add `mem_limit: 1g`, `cpus: "2"`, `pids_limit: 256` to `nntp-server` in
      `deploy/compose.yaml` — the heaviest service: innd keeps the active file/history cache
      in memory and forks a channel per feed and per reader.
- [X] T002 Add `mem_limit: 1g`, `cpus: "2"`, `pids_limit: 256` to `fastapi-server` in
      `deploy/compose.yaml` — the issue's own suggested numbers; enough for uvicorn under
      load without starving the rest of the node.
- [X] T003 Add `mem_limit: 256m`, `cpus: "0.5"`, `pids_limit: 128` to `nntp-tls` in
      `deploy/compose.yaml` — a light TLS relay, but stunnel forks a process per connection
      by default, so `pids_limit` leaves room for many peers while still bounding a
      connection flood.
- [X] T004 Add `mem_limit: 256m`, `cpus: "0.5"`, `pids_limit: 64` to `imls-react` in
      `deploy/compose.yaml` — serves a built static site; the lightest real service.
- [X] T005 Add `mem_limit: 16m`, `cpus: "0.1"`, `pids_limit: 16` to `nntp-net` in
      `deploy/compose.yaml` — only holds the network namespace (like a Kubernetes pod's
      pause container); does nothing else.
- [X] T006 Add `mem_limit: 256m`, `cpus: "0.5"`, `pids_limit: 32` to `watchtower` in
      `deploy/compose.yaml` — polls the Docker API on an interval and pulls one image at a
      time.
- [X] T007 Add a note to `INSTALL.md`, next to where `deploy/compose.yaml` is first
      introduced, documenting that production already uses `fastapi run` with no source
      mounts, and now sets resource limits on every service.

## Phase 2: Tests

- [X] T008 Add `test_every_service_has_resource_limits` to `tests/test_deploy_compose.py`,
      asserting every service (including `watchtower` under the `autoupdate` profile) has a
      positive `mem_limit`, `cpus`, and `pids_limit`; that `nntp-server` and `fastapi-server`
      each get at least 1g; and that the `nntp-net` pause container stays capped at 32m.
- [X] T009 Run the full existing suite to confirm no regression: `uv run pytest
      tests/test_deploy_compose.py -v` → 14 passed (13 pre-existing + 1 new).

## Phase 3: Validation

- [X] T010 `docker compose -f deploy/compose.yaml config` and `docker compose -f
      deploy/compose.yaml --profile autoupdate config --format json` both resolve cleanly,
      with `mem_limit`/`cpus`/`pids_limit` showing as real byte counts / numeric CPU values
      for every service — confirming Compose accepts these keys rather than silently
      dropping them.
- [X] T011 `pre-commit run --files deploy/compose.yaml INSTALL.md
      tests/test_deploy_compose.py` — all hooks pass, including `check-yaml`, `ruff`, and
      `rumdl`.
