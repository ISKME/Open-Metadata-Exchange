# Feature Specification: Strip or gate console.log calls in frontend/

**Feature Branch**: `002-strip-frontend-console-log`
**Created**: 2027-01-01
**Status**: Draft
**Input**: Upstream issue ISKME/Open-Metadata-Exchange#291

## Problem Statement

Issue #291 reported 138 `console.log` calls across 48 files under `frontend/src/`, calling
them noise in production bundles, a leak of implementation detail and user data, a
performance cost in hot render paths, and a mask over genuine warnings and errors. It proposed
an ESLint `no-console` rule, a `src/shared/debug.ts` dev-only logging helper, a cleanup pass
over the existing calls, and removing `continue-on-error: true` from the "Lint TypeScript"
step in `.github/workflows/ci.yml`.

Before changing anything, this work verified the issue's premise directly:
`grep -rn "console\.log" frontend/src | wc -l` returned **0**. A prior cleanup — the frontend
half of the audit referenced in fork issue `jsgoecke/Open-Metadata-Exchange#9`, whose
server-side `print()` half is already merged — had already removed every `console.log` call.
Only 6 `console.warn`/`console.error` calls remain, each reporting a genuine warning or error
condition, and those are explicitly out of scope per the issue itself. Separately,
`.github/workflows/ci.yml`'s `front-end` job already has no `continue-on-error` anywhere; its
own comment states "ESLint errors fail this job."

This spec reflects that actual, verified state, not the issue's stale premise. The only real
gap left by the time this work started was that nothing enforced the no-`console.log` rule
going forward, so a regression would only be caught by human review, not by CI.

## User Scenario & Testing (mandatory)

### Primary Scenario (Priority: P1)

As a maintainer of the OME frontend, when a contributor (human or agent) adds a `console.log`
call to `frontend/src` in a future pull request, the lint step must fail in CI so the
regression is caught before merge, rather than shipping silently into a production bundle.

**Independent Test**: Add `console.log('debug')` to any file under `frontend/src`, run
`npm run lint:ts`, and confirm it fails with a `no-console` violation. Remove the line and
confirm it passes again.

**Acceptance Scenarios**:

1. **Given** the current, clean `frontend/src` tree, **When** `npm run lint:ts` runs,
   **Then** it passes with no violations.
2. **Given** a new `console.log` call added anywhere under `frontend/src`, **When**
   `npm run lint:ts` runs, **Then** it fails, reporting a `no-console` error at that call site.
3. **Given** a `console.warn` or `console.error` call reporting a genuine warning or error
   condition, **When** `npm run lint:ts` runs, **Then** it passes — these are explicitly
   allowed, not noise.

### Edge Cases

- `console.warn` and `console.error` must remain allowed; they are not the noise this issue
  targets, and the six existing calls of that kind in `frontend/src` are legitimate error/warn
  reporting that should not be touched or suppressed.

## Requirements (mandatory)

### Functional Requirements

- **FR-001**: The frontend ESLint flat config (`frontend/eslint.config.mjs`) MUST enforce
  `no-console` at the `error` level for `src/**/*.{ts,tsx}`, allowing only `warn` and `error`
  (`no-console: ["error", { allow: ["warn", "error"] }]`).
- **FR-002**: This change MUST NOT require adding a `src/shared/debug.ts` helper or running a
  cleanup pass, because at the time of this change `frontend/src` already contains zero
  `console.log` calls to migrate or delete (verified by direct grep, see Problem Statement).
  Adding an unused helper file here would be dead code against this project's own style guide
  (`frontend/STYLEGUIDE.md`: "A name says what a thing is" — no speculative abstraction). If a
  genuine dev-only logging need arises later, `shared/debug.ts` remains a natural, narrowly
  scoped follow-up at that point, not a prerequisite for this fix.
- **FR-003**: This change MUST NOT remove or add `continue-on-error` on the "Lint TypeScript"
  step in `.github/workflows/ci.yml`, because no such escape hatch exists on that step today —
  the `front-end` job already fails outright on any ESLint error.

## Success Criteria (mandatory)

### Measurable Outcomes

- **SC-001**: `npm run lint:ts` passes with the new `no-console` rule active against the
  current `frontend/src` tree (verified by an actual run, not assumed).
- **SC-002**: `npm run typecheck`, `npm run format:check`, and `npm run unit` all continue to
  pass unchanged (666/666 unit tests across 67 files, at the time of this change).

## Assumptions

- The issue's "138 calls across 48 files" count, its `src/shared/debug.ts` ask, and its
  CI-gate-flip ask are either stale or already satisfied in the current codebase. Each is
  documented above with the evidence behind that conclusion, rather than silently dropped from
  scope.
