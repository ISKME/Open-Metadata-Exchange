# Tasks: Strip or gate console.log calls in frontend/

**Input**: Design documents from `/specs/002-strip-frontend-console-log/`
**Prerequisites**: plan.md, spec.md

This file documents what was done for this change, not a forward-looking plan — all tasks
below are already complete.

## Phase 1: Implementation

- [X] **T001** Add `no-console: ["error", { allow: ["warn", "error"] }]` to the rules object
      in `frontend/eslint.config.mjs`, in the block covering `NEW_CODE`
      (`src/**/*.{ts,tsx}`), so any `console.log`/`console.debug`/`console.info`/etc. call
      under `frontend/src` fails lint, while `console.warn` and `console.error` remain
      allowed.

## Phase 2: Validation

- [X] **T002** Verify the premise: `grep -rn "console\.log" frontend/src | wc -l` → confirmed
      0 (the issue's "138 across 48 files" was stale).
- [X] **T003** `cd frontend && npm run lint:ts` → pass, clean with the new rule active.
- [X] **T004** `cd frontend && npm run typecheck` → pass.
- [X] **T005** `cd frontend && npm run format:check` → pass.
- [X] **T006** `cd frontend && npm run unit` → pass, 666/666 tests across 67 files.
- [X] **T007** `cd frontend && npm audit --audit-level=high` → fails, but confirmed
      pre-existing and unrelated (no `package.json`/`package-lock.json` change in this diff);
      called out explicitly in the pull request body rather than masked or silently ignored.
- [X] **T008** Confirmed `.github/workflows/ci.yml`'s `front-end` job has no
      `continue-on-error` on the lint step (or any step) to remove — issue #291's item 4 is
      already satisfied by the existing CI config.

## Summary

One task implements the fix; the rest validate it against this repository's real checks
(`frontend/README.md`) and against the issue's other three asks, each of which turned out to
already be satisfied or inapplicable and is documented as such in spec.md rather than
silently dropped.
