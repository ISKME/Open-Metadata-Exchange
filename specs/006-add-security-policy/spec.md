# Feature Specification: Add a security policy / enable private vulnerability reporting

**Feature Branch**: `006-add-security-policy`
**Created**: 2027-01-01
**Status**: Draft
**Input**: Upstream issue ISKME/Open-Metadata-Exchange#426

## Problem Statement

The repository has no `SECURITY.md`, and GitHub's private vulnerability reporting is not
enabled for it, so there is no documented way to report a security problem privately. As more
organizations run OME nodes (see [Governance.md](../../Governance.md)), that gap matters more:
a node operator who finds a vulnerability has nowhere to send it except a public issue.

## Primary Scenario

**P1**: A researcher (or node operator) who finds a vulnerability in the node, server, or
frontend code wants to report it without exposing it publicly before a fix ships. Today they
have to either open a public issue or guess at a contact. They should instead find a documented,
private channel to report it.

### Acceptance Scenarios

1. **Given** a researcher who finds a vulnerability, **When** they look at the repository root,
   **Then** they find a `SECURITY.md` naming a private contact and explicitly telling them not
   to open a public issue.
2. **Given** that same researcher, **When** they read `SECURITY.md`, **Then** they find a plain
   statement of what is supported (the latest CalVer release, no backport policy) and an honest
   statement of response-time expectations (best-effort, no committed SLA), rather than an
   invented guarantee.
3. **Given** a maintainer with admin access, **When** they read the policy, **Then** they see an
   explicit recommendation to also enable GitHub's private vulnerability reporting for the
   repository, since this change cannot toggle that setting itself.

## Functional Requirements

- **FR-001**: The repository MUST have a `SECURITY.md` at its root describing supported
  versions, how to report a vulnerability privately, what not to do (no public issue), response
  time expectations, and scope (node/server/frontend code, including third-party dependency
  vulnerabilities not already tracked by existing CI/Dependabot coverage).
- **FR-002**: `SECURITY.md` MUST use a contact address that already exists in the repository's
  documentation (not a newly invented one), and MUST flag to maintainers if a more specific
  `security@` contact would be preferable.
- **FR-003**: `SECURITY.md` MUST NOT state a response-time SLA or a backport policy that nothing
  in the repository actually backs.

## Success Criteria

- `SECURITY.md` exists at the repository root and covers all five items in FR-001.
- The contact used (`support@iskme.org`) is the same one already published in
  `CODE_OF_CONDUCT.md`; no new, unverified address is introduced.
- `rumdl`/`pre-commit` passes on the new file.

## Assumptions

- Turning on **Settings → Code security → Private vulnerability reporting** is a GitHub
  org/repo setting that only an ISKME maintainer with admin access can change. It is out of
  scope for this pull request; `SECURITY.md` instead recommends that a maintainer enable it.
- `support@iskme.org`, already the Code of Conduct contact, is reused because no more specific
  security contact exists anywhere else in the repository's Markdown documentation.
