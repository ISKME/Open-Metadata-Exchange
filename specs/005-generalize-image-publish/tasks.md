# Tasks: Let ISKME's own fork publish pre-built Docker images too

**Input**: Design documents from `/specs/005-generalize-image-publish/`
**Prerequisites**: plan.md, spec.md

## Phase 1: Implementation

- [X] T001 Generalize the `publish` job's `if:` condition in
      `.github/workflows/publish-images.yml` from
      `github.repository_owner == 'odisee-ome-2627'` to
      `github.repository_owner == 'odisee-ome-2627' || github.repository_owner == 'ISKME'`,
      leaving every other owner skipped (FR-001).
- [X] T002 Make `IMAGE_PREFIX` in `.github/workflows/publish-images.yml` owner-conditional
      (`ghcr.io/ISKME` when `repository_owner == 'ISKME'`, else `ghcr.io/odisee-ome-2627`) so
      an ISKME run never attempts to push into the fork's namespace (FR-002).
- [X] T003 Update the workflow's explanatory comments above `env:` and above the job's `if:`
      to describe the new two-owner behavior, replacing the old one-fork-only wording, and
      note that this alone does not turn on publishing for ISKME (FR-003).

## Phase 2: Validation

- [X] T004 Run `pre-commit run --files .github/workflows/publish-images.yml` (via `uvx
      pre-commit`, since pre-commit wasn't preinstalled in this environment) — all hooks
      passed, including `zizmor` (GitHub Actions security linter) and `check-yaml` (SC-001).
- [X] T005 Confirm by reading the resolved `if:`/`IMAGE_PREFIX` logic that the
      `odisee-ome-2627` fork's existing behavior is unchanged (SC-002).
- [X] T006 Note in the PR body that `actionlint` was not available in this environment and was
      not installed solely for this change, and that a true end-to-end run (real GHCR push
      under each owner's identity) cannot be triggered from a contributor branch/PR — both are
      explicitly accepted limitations, documented rather than silently skipped.
