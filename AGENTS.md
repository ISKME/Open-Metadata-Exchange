# AGENTS.md

Instructions for AI coding agents (Claude Code, Copilot, Cursor, etc.) working in this
repository. For human-oriented procedure and behavioral norms not covered here, see
[CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Project shape

- **Backend**: Python, FastAPI (`server/main.py`), peered over NNTP/INN, with a PostgreSQL
  node database.
- **Frontend**: React + Vite, Feature-Sliced Design layers (`app`, `pages`, `widgets`,
  `features`, `entities`, `shared`, plus `api`), in `frontend/`. See
  [frontend/README.md](frontend/README.md) and `frontend/STYLEGUIDE.md`.
- **Plugins**: metadata source integrations live under `server/plugins/` (one module per
  source, e.g. `eric`, `openstax`, `wikipedia_images`, `dspace`). New integrations go here.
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

## Everything else

For contribution workflow (forking, branching, PRs), community behavior expectations, and
governance, defer to [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md),
and [Governance.md](Governance.md) — don't duplicate or override them here.
