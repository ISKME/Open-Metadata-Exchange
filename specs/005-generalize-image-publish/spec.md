# Feature Specification: Let ISKME's own fork publish pre-built Docker images too

**Feature Branch**: `005-generalize-image-publish`
**Created**: 2027-01-01
**Status**: Draft
**Input**: Upstream issue ISKME/Open-Metadata-Exchange#208

## Problem Statement

A requester building an OME node for a Kubernetes deployment asked for pre-built Docker images
so they don't have to clone the repo and build images themselves. Pre-built images already
exist today: `.github/workflows/publish-images.yml` builds and pushes `ome-api`,
`ome-frontend`, `ome-nntp` and `ome-stunnel` to GHCR under the `odisee-ome-2627` fork, and
`deploy/compose.yaml` already defaults to pulling those images — an operator following
INSTALL.md does not need to build anything.

The real gap is that `publish-images.yml` only runs when `github.repository_owner ==
'odisee-ome-2627'`, so the source repository `ISKME/Open-Metadata-Exchange` itself has no way
to publish its own images under its own name. Flipping that on is ISKME's own call: it also
needs `packages: write` enabled for `GITHUB_TOKEN` in ISKME's own Actions settings, a
repository/org-level toggle only ISKME's maintainers control. This change makes ISKME
publishing *possible*, not automatic.

## User Scenario & Testing (mandatory)

### Primary Scenario (Priority: P1)

An ISKME maintainer who enables `packages: write` for `GITHUB_TOKEN` wants a push to
`main`/`staging`/`production` in their own repository to publish `ome-api`, `ome-frontend`,
`ome-nntp` and `ome-stunnel` images under their own GHCR namespace, without affecting the
existing fork's publishing at all.

**Independent Test**: Read the workflow's `if:` condition and `IMAGE_PREFIX` logic; confirm a
run under `github.repository_owner == 'odisee-ome-2627'` behaves identically to before, and a
hypothetical run under `'ISKME'` would push to `ghcr.io/ISKME/...` instead of failing against
the fork's namespace.

**Acceptance Scenarios**:

1. **Given** the workflow runs in the `odisee-ome-2627` fork, **When** it pushes to `main`,
   **Then** images still publish to `ghcr.io/odisee-ome-2627/...` exactly as before (unchanged).
2. **Given** the workflow were to run with `repository_owner == 'ISKME'`, **When** it pushes to
   `main`, **Then** `IMAGE_PREFIX` resolves to `ghcr.io/ISKME/...` instead of the fork's
   namespace.
3. **Given** any other fork, **When** it pushes to `main`, **Then** the publish job is still
   skipped entirely (unchanged).

### Edge Cases

- Any fork other than `odisee-ome-2627` or `ISKME` must remain a no-op, exactly as before.

## Requirements (mandatory)

### Functional Requirements

- **FR-001**: The `publish` job's `if:` MUST run for `repository_owner` in `{odisee-ome-2627,
  ISKME}` and skip for every other owner.
- **FR-002**: `IMAGE_PREFIX` MUST resolve per-owner so an ISKME run never attempts to push into
  the fork's GHCR namespace (which it has no write access to).
- **FR-003**: This change MUST NOT cause any image publish to actually start happening for
  ISKME until ISKME's own maintainers separately enable `packages: write` for `GITHUB_TOKEN` —
  that is an explicit non-goal, not an oversight.

## Success Criteria (mandatory)

### Measurable Outcomes

- **SC-001**: pre-commit (incl. `zizmor`, `check-yaml`) passes on the changed workflow file.
- **SC-002**: The fork's existing publishing behavior is provably unchanged by reading the
  resolved condition/prefix logic.

## Assumptions

- `promote-images.yml` (release tagging) is deliberately out of scope — a separate
  trust/release-policy decision, not what #208 asks for.
- Real end-to-end validation (an actual GHCR push under ISKME's identity) isn't possible from
  this PR; reviewed-by-reading is the correct bar here, stated explicitly.
