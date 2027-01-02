# AGENTS.md

Instructions for AI coding agents (Claude Code, Copilot, Cursor, etc.) working in this
repository. For human-oriented procedure and behavioral norms not covered here, see
[CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

**Why this file, and not just `.github/copilot-instructions.md` or `.github/skills/*`:**
a root-level `AGENTS.md` is the tool-agnostic convention most coding agents (Claude Code,
Copilot, Cursor, Codex, and others) look for first, in any repository, without per-tool
configuration. `.github/copilot-instructions.md` and `.github/skills/plugin.md` predate it
here and still hold genuinely useful detail — this file links to them rather than
duplicating them — but an agent that only reads the obvious entry point can miss them, which
is part of what [#285](https://github.com/ISKME/Open-Metadata-Exchange/pull/285) ran into
(see "Before opening a pull request" below). Point an agent at this file first.

## Project shape

- **Backend**: Python, FastAPI (`server/main.py`), peered over NNTP/INN, with a PostgreSQL
  node database. Coding conventions: see [Python conventions](#python-conventions) below.
- **Frontend**: React + Vite, Feature-Sliced Design layers (`app`, `pages`, `widgets`,
  `features`, `entities`, `shared`, plus `api`), in `frontend/`. See
  [frontend/README.md](frontend/README.md) and `frontend/STYLEGUIDE.md`.
- **Plugins**: metadata source integrations live under `server/plugins/` (one module per
  source, e.g. `eric`, `openstax`, `wikipedia_images`, `dspace`). New integrations go here —
  follow [`.github/skills/plugin.md`](.github/skills/plugin.md) step by step; it has the full
  walkthrough (models, the `OMEPlugin` subclass, bulk import, NNTP article generation) and a
  required CI-breaking step this file only summarizes below.
- **Deployment**: Docker Compose services (`fastapi-server`, `nntp-server`, `imls-react`, a
  Postgres database), see `docker-compose.yml`.

## Required tooling

- [`uv`](https://docs.astral.sh/uv) — Python package/project manager. Set up with:
  ```bash
  uv sync --group dev
  ```
  Add `--group docs` to also build the documentation.
- [`pre-commit`](https://pre-commit.com) — formats, lints, and tests files. Install and
  enable before making changes:
  ```bash
  uv tool install pre-commit  # or brew install pre-commit
  pre-commit install
  ```
- **Docker Desktop** — required; several tests and the peering workflow depend on it.

**Run `uvx pre-commit run --all-files` after every change, not just before opening a PR.**
It formats, lints (`ruff`, `rumdl`, `eslint` on `frontend/**/*.ts(x)`), and spell-checks
(`codespell`); the `eslint` hook needs `frontend/node_modules`, so run `cd frontend && npm
ci` once. pre-commit.ci can't install those packages and skips that hook there, which is why
the `front-end` CI job runs the same ESLint check again on every PR — don't rely on
pre-commit.ci alone to catch a frontend lint failure.

## Python conventions

(Condensed from [`.github/copilot-instructions.md`](.github/copilot-instructions.md); read
that file for the full list.)

- Python >= 3.13, managed with `uv`; follow `ruff` (`pyproject.toml`).
- Pydantic `BaseModel` for data models; `MappingProxyType` for immutable dict class
  attributes (`ruff` rule `RUF012`).
- Raise with a message variable: `msg = "..."; raise NotImplementedError(msg)` (`ruff` rule
  `EM101`).
- **Do not** add `from __future__ import annotations` to a Pydantic model file that has a
  `datetime` field — `ruff` rule `TC003` flags the runtime import as type-checking-only,
  which breaks Pydantic's runtime validation.
- Prefer `httpx2.AsyncClient()` over `httpx2.Client()`; name the variable `httpx_async_client`
  or `nntp_client`, not the ambiguous `client`.
- Chain `.raise_for_status()` onto the same line as the request call (it returns `self`);
  don't split it onto its own line.
- Use `contextlib.suppress(...)` instead of a bare `try/except/continue` (`ruff` rule
  `SIM105`).

## Running tests (backend)

CI runs two jobs from `.github/workflows/ci.yml`:

- `inn-docker_uv` (INN + PostgreSQL services on the runner), the thread-safety suite:
  ```bash
  uv run pytest --iterations=8 --parallel-threads=auto --ignore-gil-enabled
  ```
  This runs every test multiple threads at once, 8 times per thread
  (`pytest-run-parallel`), to catch code that isn't thread-safe.
- `peering` (no services; starts two INN nodes of its own in Docker), the NNTP
  peer-exchange tests:
  ```bash
  uv run pytest tests/peering -m peering -v
  ```
  See `tests/peering/README.md`. A plain `uv run pytest` skips these.

Most individual tests need only `.venv`, e.g.:

```bash
uv run pytest tests/test_dspace_save.py tests/test_schemas.py tests/test_oai_pmh.py
```

Tests that import the app or the NNTP pool need INN on port 119 (`NNTP_SERVER`, default
`127.0.0.1`); node-database tests need `OME_DATABASE_URL` (use a throwaway database) and are
skipped without it; `tests/test_frontend_nginx.py` needs Docker and is skipped without it.
For running the full suite reproducibly (including on a Mac), see the containerized
recipe in [CONTRIBUTING.md](CONTRIBUTING.md#all-tests-on-your-own-machine).

## Frontend: lint, test, build

From `frontend/`:

| Command | Checks |
| --- | --- |
| `npm run typecheck` | TypeScript, `strict` |
| `npm run lint:ts` | ESLint (`lint:ts:fix` autofixes) |
| `npm run format:check` | Prettier on `src/` (`format` writes changes) |
| `npm run unit` | Vitest unit tests (`src/**/*.test.ts(x)`) |
| `npm run e2e` | Playwright e2e tests, against the production build |
| `npm run lighthouse` | Lighthouse CI against the budget in `lighthouserc.cjs` |

The `front-end` CI job runs the first four plus `npm audit` on every PR to `main`.
`npm run e2e` and `npm run lighthouse` need `npm run build:prod` first, then
`npx playwright install chromium`.

`npm audit --audit-level=high` must pass — any high/critical vulnerability in any frontend
package (including dev tools) fails the PR. As of this writing it does **not** currently pass
clean: there are 4 known transitive vulnerabilities (`js-yaml`, `minimatch`, and
`@isaacs/nonrecursive-glob-match`, via `@redocly/openapi-core`), tracked and already being
fixed in PR #545. Don't assume the audit is clean without checking; don't re-fix what #545
already addresses.

Dependabot opens one PR/week for minor+patch updates and a separate PR per major update
(waits 7 days after release). A package imported by `frontend/src` belongs in
`dependencies`, not `devDependencies`.

## Releases

CalVer (`yyyy.mm.dd`), cut via the `release` GitHub Actions workflow (Actions → release →
Run workflow, enter e.g. `2026.04.27`). See
[CONTRIBUTING.md](CONTRIBUTING.md#make-a-release) for the manual alternative and the
image-promotion step.

## Before opening a pull request

[PR #285](https://github.com/ISKME/Open-Metadata-Exchange/pull/285) was closed after a
maintainer asked for more testing on automated PRs before they're opened, specifically
pointing at `.github/copilot-instructions.md` and `.github/skills/*`. This checklist exists
because of that — run all of it, not just the parts that touch the files you changed:

1. `uvx pre-commit run --all-files`.
2. The backend tests relevant to what changed, at minimum (see "Running tests" above); run
   the full `uv run pytest --iterations=8 --parallel-threads=auto --ignore-gil-enabled` if the
   change touches shared or concurrent state.
3. If you touched `frontend/`: `npm run lint:ts`, `npm run typecheck`, `npm run unit`, and
   `npm run build:prod` — all four run in CI (`front-end` job) on every PR, so a failure here
   is a failure there.
4. **If you added or changed a plugin under `server/plugins/`**: follow
   [`.github/skills/plugin.md`](.github/skills/plugin.md) in full, and do not skip its step 8
   — update every `len(channels) == ...` assertion in `tests/test_ome_node.py` to match
   `find server/plugins -mindepth 1 -maxdepth 1 -type d | wc -l`. CI fails with an
   `AssertionError` if this is missed, and it is the single most common reason an
   automated plugin PR fails review.
5. If you added a plugin, also confirm its Sphinx page is wired in:
   `test -f docs/_build/html/server/plugins/<plugin_name>/README.html` after
   `uv run sphinx-build -c docs . docs/_build/html`.

**This checklist is a stopgap, not the fix.** It only works if an agent (or a person) actually
reads and follows it — that's exactly the failure mode #285 ran into. The durable fix is
making CI enforce this regardless of who opens the PR, and today it doesn't fully: the `e2e`
workflow's `flow-tests` job is gated `if: github.repository ==
'odisee-ome-2627/Open-Metadata-Exchange'`, so Playwright e2e and Lighthouse budget checks
never run as an enforced gate on a PR against `ISKME/Open-Metadata-Exchange` itself, or
against a contributor's own fork — only inside that one separate fork. Tracked separately in
[#551](https://github.com/ISKME/Open-Metadata-Exchange/issues/551); don't assume this file's
checklist covers what CI should.

## Everything else

For contribution workflow (forking, branching, PRs), community behavior expectations, and
governance, defer to [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md),
and [Governance.md](Governance.md) — don't duplicate or override them here.
