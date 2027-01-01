# Tasks: preseed.sh fails silently on a refused peer

**Input**: Design documents from `specs/003-preseed-silent-failure/` (spec.md, plan.md)
**Prerequisites**: plan.md (Technical Context, Constitution Check)

## Phase 1: Implementation

- [X] T001 Check the exit code of `actsync` in
      `server_config/news_server/preseed.sh.j2`; on failure, send its captured
      output through `logger -t preseed -p news.err` (naming the peer and
      target) and `exit 1` instead of continuing to `getlist`.
- [X] T002 Check the exit code of `getlist` (the first stage of its pipe into
      `sed`/`awk`, via `${PIPESTATUS[0]}`) in the same file; on failure, log its
      captured stderr the same way and `exit 1` before writing/using
      `/root/pullnews.marks`.
- [X] T003 Check the exit code of `pullnews`; on failure, log its captured
      output the same way and `exit 1`.
- [X] T004 Confirm the happy path (peer reachable and permitted) is unchanged:
      same three commands, same arguments, only error handling added around
      them — no `set -e` needed since every step is now checked explicitly,
      matching the style already used in `docker-entrypoint.sh`.

## Phase 2: Docs

- [X] T005 Add a short note to `INSTALL.md` at step 8.4 (restarting the node
      after adding a peer — the point where `preseed.sh`'s first pull actually
      runs): the pull only succeeds once the peer has added this node too, and
      what the failure looks like now (`docker compose logs nntp-server` shows
      "no permission to talk") instead of a silent, groups-only start.

## Phase 3: Validation

- [X] T006 Render `preseed.sh.j2` with `config.json.example` via
      `tools/docker_tools/j2_related/render_config.py --stdout` and run
      `shellcheck` (repo's `.shellcheckrc`) on the rendered output. Result:
      clean, no warnings.
- [X] T007 Run the existing unit tests that render this template:
      `uv run pytest tests/test_peer_fields.py tests/test_tls_peers.py`.
      Result: 45 passed, unchanged by this fix.
- [X] T008 Build `Dockerfile-nntp` locally and confirm, with a real container,
      that `docker compose post_start` hook output does **not** reach
      `docker compose logs` (minimal compose repro), and that `logger` **does**
      reach `docker logs` via the image's existing `busybox syslogd` +
      `syslog.conf` setup (sent a test message, saw it in `docker logs`
      immediately).
- [X] T009 Run the updated `preseed.sh` directly inside a live container
      against a peer address that refuses the connection, and confirm
      `docker logs` shows the failure, including the underlying tool's own
      error text (the same failure class as the issue's "502 You have no
      permission to talk. Goodbye!"):
      `preseed: actsync against peer widget (127.0.0.1:19119) failed: ... actsync: cannot connect to server: Connection refused`
- [X] T010 `pre-commit run --files server_config/news_server/preseed.sh.j2 INSTALL.md`
      — all hooks pass.
