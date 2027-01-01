# Implementation Plan: preseed.sh fails silently on a refused peer

**Branch**: `003-preseed-silent-failure` | **Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/003-preseed-silent-failure/spec.md`

## Summary

`preseed.sh.j2` runs `actsync`, `getlist` and `pullnews` for each peer without checking
their exit codes. Fix: check each step's exit code and, on failure, send the failing
tool's own error output through `logger` (syslog), the same path `innd`/`innfeed`/`nnrpd`
already use to reach the container's stdout — and therefore `docker compose logs
nntp-server` — via `busybox syslogd`. `set -e` alone was considered and rejected: it
would stop the script, but a `post_start` hook's own stdout/stderr does not reach
`docker compose logs` at all (confirmed empirically, see below), so the error text would
still be invisible to the operator without the `logger` step.

## Technical Context

- **Language/runtime**: POSIX-ish shell (`#!/usr/bin/bash`, already using bash-isms like
  `${PIPESTATUS[0]}`), as a Jinja2 template (`preseed.sh.j2`) rendered at container start
  by `tools/docker_tools/j2_related/render_config.py` (invoked from
  `docker-entrypoint.sh`), not at build time.
- **Lint**: `shellcheck`, configured by the repo's root `.shellcheckrc`
  (`SC1091`, `SC2086`, `SC2181`, `SC2231` disabled). `.j2` templates are not linted
  directly in CI (`ci.yml`'s `shellcheck` job runs `find . -name "*.sh" -exec shellcheck`,
  which does not match `*.j2`); verified by rendering the template with
  `config.json.example` and running `shellcheck` on the rendered output locally.
- **Runtime target**: Docker, specifically the `nntp-server` service built from
  `Dockerfile-nntp`, started via `docker-compose.yml`'s `post_start` hook
  (`wait_for_tcp.sh` then `preseed.sh`).
- **Logging path already in the image**: `busybox syslogd -n -S` (started by
  `docker-entrypoint.sh`) with `/etc/syslog.conf` (`*.* -`) sends every syslog message to
  the container's stdout, which is how `innd`/`innfeed`/`nnrpd`/`controlchan` already
  reach `docker logs`/`docker compose logs`. `/usr/bin/logger` (from `bsdutils`, not
  busybox) is present in the built image and was used to confirm this path works for an
  arbitrary message before wiring it into `preseed.sh.j2`.

## Constitution Check

This repository does not expose `.specify/memory/constitution/` to this worktree, but the
project visibly treats NNTP/INN-facing code paths as warranting dedicated test coverage
elsewhere (for example `tests/test_blocking_calls.py` for the event-loop principle,
`tests/test_tls_peers.py` and `tests/test_peer_fields.py` for the peering templates
themselves).

For this change specifically: the two existing unit test files that render
`preseed.sh.j2` already cover the happy-path *text* of the template and continue to pass
unmodified after this fix (confirmed: `uv run pytest tests/test_peer_fields.py
tests/test_tls_peers.py` → 45 passed). No prior automated test exercised the *failure*
path (a refused connection) at all — `preseed.sh` had no coverage of that before this
change either (`grep -rl preseed tests/` shows only the peering integration test's
happy-path `wait_group` check and the two rendering unit tests above).

Decision: do not add a new Docker-based automated test for the failure path. The
peering integration tests (`tests/peering/`) spin up two real INN nodes over a shared
compose network specifically to test the happy path of peering; building a second,
adversarial topology (a peer that actively refuses the node) only to assert a log line
appears would be a disproportionately heavy fixture for what this issue asks for. The
bar instead is: `shellcheck` clean, the existing rendering tests passing unchanged, and a
real local Docker run exercising the actual failure (documented in the PR). This matches
how `preseed.sh` was tested before this change (not at all, beyond the happy-path
rendering/integration tests) — the gap closed here is operator-visible error reporting,
not the addition of a new test tier for this script.

No new complexity (abstractions, dependencies, or indirection) is introduced, so there is
nothing to track in a Complexity Tracking section.

## Project Structure

### Files touched

```
server_config/news_server/preseed.sh.j2   # exit-code checks + logger on failure, per step
INSTALL.md                                 # note at step 8.4: peer must allow this node first
```

No new files, no schema changes, no new dependencies (`logger` is already present in the
built image).

## Phase 0: Research

Two empirical questions, both answered by running real containers locally (see
tasks.md Phase 3 and the PR description for the exact commands/output):

1. Does `docker compose logs` surface `post_start` hook stdout/stderr at all? **No** —
   verified with a minimal compose file; the hook's output only appears in the console
   of `docker compose up` (not `-d`), never in `docker compose logs`.
2. Does anything already reach `docker compose logs` reliably from inside this
   container, and can `preseed.sh` use the same path? **Yes** — `busybox syslogd` +
   `/usr/bin/logger`, already relied on for INN's own daemons.

## Phase 1: Design

No data model, no new contracts/APIs, no new CLI surface: this is an error-handling and
logging change inside an existing shell script template, plus a documentation note. The
"design" is fully captured by FR-001..FR-003 in spec.md and the Technical Context above.
