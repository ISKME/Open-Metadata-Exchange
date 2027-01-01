# Feature Specification: preseed.sh fails silently on a refused peer

**Feature Branch**: `003-preseed-silent-failure`
**Created**: 2027-01-01
**Status**: Draft
**Input**: Upstream issue ISKME/Open-Metadata-Exchange#425

## Problem Statement

`docker-compose.yml` runs `preseed.sh` (rendered from `preseed.sh.j2` by
`Dockerfile-nntp`) as a `post_start` hook on the `nntp-server` service, to pull groups
and articles from each configured peer with `actsync`, `getlist` and `pullnews`.

When a peer refuses the connection (for example because that peer has not yet added
this node as one of its own peers), none of this is visible to the operator:
`docker compose logs nntp-server` is empty, `/var/log/news/` has nothing either, and the
node simply comes up with only its `local.*` groups — looking like a successful, peerless
start rather than a failed pull. The real reason
(`getlist: unexpected server response: 502 You have no permission to talk.  Goodbye!`)
only shows up if the operator happens to re-run the same `actsync`/`getlist`/`pullnews`
command by hand inside the container.

## Primary Scenario

**P1**: An operator has just added a peer to `config.json` and restarts the node
(INSTALL.md step 8.4), but the peer's admin has not yet added this node as their own
peer. The operator should see the actual failure reason in their normal
`docker compose logs nntp-server` output, instead of a silent, groups-only start that
gives no indication anything went wrong.

### Acceptance Scenarios

1. **Given** a peer in `config.json` that refuses the connection (not yet allowed on
   their side), **When** `preseed.sh` runs its `post_start` pull, **Then** the failure
   (including the tool's own error text, e.g. the `502 ...` line) is visible in
   `docker compose logs nntp-server`, and the script stops instead of silently
   continuing to the next step as if nothing happened.
2. **Given** a peer that accepts the connection, **When** `preseed.sh` runs, **Then**
   `actsync`, `getlist` and `pullnews` behave exactly as before: no change to the
   happy-path pull.

## Functional Requirements

- **FR-001**: A failing `actsync`, `getlist`, or `pullnews` step for a peer MUST stop
  `preseed.sh` for that peer rather than silently continuing to the next command with
  stale or partial state.
- **FR-002**: The failure, including the underlying tool's own error output, MUST be
  visible through the path an operator actually checks: `docker compose logs
  nntp-server`. (`post_start` hook stdout/stderr alone does not reach that path — see
  plan.md.)
- **FR-003**: Behavior on the happy path (peer reachable and permitted) MUST be
  unchanged: same commands, same arguments, same resulting pulled groups/articles.

## Success Criteria

- `shellcheck`, using this repo's `.shellcheckrc`, is clean on the rendered template.
- A real Docker build/run of `Dockerfile-nntp`, with `preseed.sh` executed against a
  peer address that refuses the connection, shows the failure (with the tool's own error
  text) in `docker logs` (equivalent to `docker compose logs nntp-server` for this
  container). This was run and confirmed locally; see plan.md and the PR description for
  the exact log line observed.
- Existing tests that render `preseed.sh.j2` (`tests/test_peer_fields.py`,
  `tests/test_tls_peers.py`) continue to pass unchanged, confirming the happy-path
  rendered text is unaffected.

## Assumptions

- `preseed.sh`/`preseed.sh.j2` has no prior automated test of its *failure* behavior.
  `grep -rl preseed tests/` only turns up: the peering integration test, which checks
  that the expected newsgroup eventually appears (the happy path), and two unit tests
  that assert on substrings of the rendered template text. Neither exercises a refused
  connection. No new heavyweight Docker-based failure-path test is added for this fix;
  see plan.md's Constitution Check for why.
- The fix targets visibility of failures an operator would otherwise miss, not retries,
  backoff, or alerting — those are out of scope for this issue.
