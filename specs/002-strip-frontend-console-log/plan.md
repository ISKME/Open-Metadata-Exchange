# Implementation Plan: Strip or gate console.log calls in frontend/

**Branch**: `002-strip-frontend-console-log` | **Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/002-strip-frontend-console-log/spec.md`

## Summary

Enforce the no-`console.log` rule that issue #291 asked for, against the codebase's actual
current state rather than its stale description of it. `frontend/src` already contains zero
`console.log` calls (a prior audit removed them), so the cleanup pass and the debug-helper
addition the issue describes are not needed now; the CI lint step already has no
`continue-on-error` to remove. The one real gap is enforcement: add
`no-console: ["error", { allow: ["warn", "error"] }]` to `frontend/eslint.config.mjs` so a
future regression fails `npm run lint:ts` and the `front-end` CI job instead of only being
caught by review.

## Technical Context

**Language/Version**: TypeScript (strict), ESLint flat config (`eslint.config.mjs`, ESLint 9+)
**Primary Dependencies**: `@eslint/js`, `typescript-eslint`, `@eslint-react/eslint-plugin`,
`eslint-plugin-import-x` — all already present; no new dependency added.
**Storage**: N/A (lint configuration only)
**Testing**: `npm run lint:ts` (ESLint), `npm run typecheck` (tsc), `npm run format:check`
(Prettier), `npm run unit` (Vitest) — the four checks `frontend/README.md` names as the real
gate for a frontend change.
**Target Platform**: Frontend build tooling (Vite/ESLint), not shipped to the browser.
**Project Type**: Web — this plan touches only `frontend/` tooling config, no backend code.
**Performance Goals**: N/A — a lint rule addition has no runtime performance surface.
**Constraints**: Per `frontend/README.md`, no new npm dependency may be added for something
this small; the fix must be a pure config change.
**Scale/Scope**: One file, one line (`frontend/eslint.config.mjs`).

## Constitution Check

This change touches only frontend lint tooling configuration
(`frontend/eslint.config.mjs`) — no backend/server code, no data model, no API surface, and no
test-first safety property is being guarded here (it is a static-analysis rule addition, not a
runtime behavior change). No repository constitution principle concerning backend mutation
testing, data persistence, or service behavior applies to this change. No violations to
record.

## Project Structure

### Documentation (this feature)

```
specs/002-strip-frontend-console-log/
├── spec.md      # This feature's specification
├── plan.md      # This file
└── tasks.md     # Task breakdown (Phase 1: implementation, Phase 2: validation)
```

### Source Code (repository root)

```
frontend/
└── eslint.config.mjs   # The one file this change touches: adds the no-console rule
```

No other file in the repository is modified by this change.

**Structure Decision**: Single-file frontend tooling config change; no new source directories,
no new modules, no structural decision beyond where the existing flat-config rules object
already lives.
