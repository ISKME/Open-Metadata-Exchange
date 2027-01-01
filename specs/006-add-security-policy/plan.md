# Implementation Plan: Add a security policy / enable private vulnerability reporting

**Branch**: `006-add-security-policy` | **Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/006-add-security-policy/spec.md`

## Summary

Add `SECURITY.md` at the repository root, in the project's existing terse documentation style
(see `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`). It states the CalVer release model and lack of a
formal backport policy, reuses the existing `support@iskme.org` contact for private reports,
tells reporters not to open a public issue, is honest that there is no committed response-time
SLA, and notes the existing Dependabot/`npm audit` coverage for third-party dependency CVEs.
The GitHub-setting half of the issue (enabling private vulnerability reporting) cannot be done
from a pull request; the PR body recommends a maintainer enable it.

## Technical Context

- **Language/runtime**: Markdown documentation only. No code, no tests, no schema or API
  changes.
- **Tooling**: `pre-commit` lints Markdown with `rumdl` (per `CONTRIBUTING.md`).

## Constitution Check

No backend code, service, or API surface is touched, so no constitution principle (test-first,
event-loop safety, etc.) applies to this change. This is a pure documentation addition.

## Project Structure

### Files touched

```
SECURITY.md                                  # new: the security policy itself
specs/006-add-security-policy/spec.md        # this feature's spec
specs/006-add-security-policy/plan.md        # this file
specs/006-add-security-policy/tasks.md       # task breakdown
```

No new dependencies, no code changes, no test changes.

## Structure Decision

Single new root-level Markdown file (`SECURITY.md`), plus the Spec Kit planning artifacts for
this feature under `specs/006-add-security-policy/`. No other structural changes.
