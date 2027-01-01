# Tasks: Add a security policy / enable private vulnerability reporting

**Input**: Design documents from `specs/006-add-security-policy/` (spec.md, plan.md)
**Prerequisites**: plan.md (Technical Context, Constitution Check)

## Phase 1: Implementation

- [X] T001 Write `SECURITY.md` at the repository root: supported versions (latest CalVer
      release, no formal backport policy), how to report a vulnerability privately
      (`support@iskme.org`, reused from `CODE_OF_CONDUCT.md`), what not to do (no public
      issue), response time (best-effort, no committed SLA), and scope (node/server/frontend
      code, including third-party dependency CVEs not already tracked by Dependabot/`npm
      audit`).
- [X] T002 Confirm no more specific security contact exists anywhere in the repository's
      Markdown documentation before reusing `support@iskme.org`
      (`grep -rn` for `@`-addresses across `*.md`).

## Phase 2: Validation

- [X] T003 `pre-commit run --files SECURITY.md specs/006-add-security-policy/spec.md
      specs/006-add-security-policy/plan.md specs/006-add-security-policy/tasks.md` —
      all hooks pass.
