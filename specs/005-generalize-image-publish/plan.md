# Implementation Plan: Let ISKME's own fork publish pre-built Docker images too

**Branch**: `005-generalize-image-publish` | **Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/005-generalize-image-publish/spec.md`

## Summary

Generalize `.github/workflows/publish-images.yml` so its `publish` job also runs when
`github.repository_owner == 'ISKME'`, in addition to the existing `odisee-ome-2627` fork, and
make `IMAGE_PREFIX` resolve per-owner so an ISKME run pushes to `ghcr.io/ISKME/...` instead of
the fork's namespace. Any other fork remains a no-op. `promote-images.yml` is left untouched.

## Technical Context

**Language/Version**: YAML (GitHub Actions workflow syntax)
**Primary Dependencies**: GitHub Actions expression syntax (`${{ }}`), `docker/build-push-action`,
`docker/login-action` (unchanged in this PR)
**Storage**: N/A
**Testing**: No unit/integration test framework applies to a workflow-config file; validation
is `pre-commit` (specifically the `zizmor` GitHub Actions security linter and `check-yaml`).
Live end-to-end validation would require real GHCR push credentials under each owner, which
isn't available from a contributor branch — reviewed-by-reading is the accepted bar, per the
spec's Assumptions.
**Target Platform**: GitHub Actions (ubuntu-latest runners)
**Project Type**: single repository CI/CD configuration change
**Performance Goals**: N/A
**Constraints**: Diff must stay minimal and obviously-correct; must not change the
`odisee-ome-2627` fork's existing behavior in any way; must not touch `promote-images.yml`.
**Scale/Scope**: One file, `.github/workflows/publish-images.yml`; ~10 changed lines.

## Constitution Check

This repository's `CONTRIBUTING.md` treats changes to CI/CD files carefully — they run with
real credentials (`packages: write`) and affect every push to `main`/`staging`/`production`.
Per that convention, this PR is scoped as narrowly as possible: only the one condition and one
env var that the issue actually requires are touched; `promote-images.yml` (the
release-tagging workflow, a separate release-policy decision) is explicitly left alone; no
other workflow, docs, or code files are modified unless found to be actively inaccurate (none
were). No constitution violations to justify.

## Project Structure

### Documentation (this feature)

```
specs/005-generalize-image-publish/
├── spec.md
├── plan.md
└── tasks.md
```

### Source Code (repository root)

```
.github/workflows/publish-images.yml   # only file changed
```

**Structure Decision**: Single-file CI/CD change; no new modules, packages, or directories are
introduced.

## Complexity Tracking

*No violations to justify — this section is intentionally empty.*
