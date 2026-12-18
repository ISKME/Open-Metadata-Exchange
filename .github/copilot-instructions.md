# GitHub Copilot Instructions for Open Metadata Exchange (OME)

## Project Overview

Open Metadata Exchange (OME) is a distributed, decentralized network for sharing metadata
about Open Educational Resources (OER). It enables OER libraries to publish, subscribe to,
and exchange standardized metadata across a peer-to-peer network — solving the "islands of
information" problem where each OER platform stores data in its own silo.

### Key Goals

- **Interoperability**: Enable different OER libraries to publish and subscribe to resource metadata.
- **Standardization**: A common `EducationResource` metadata format facilitates cross-platform search and sharing.
- **Decentralization**: Metadata is stored across multiple nodes for resilience and longevity.
- **Scalability**: The system handles a growing number of resources without performance degradation.

## Architecture

```mermaid
sequenceDiagram
    participant Browser
    participant Frontend-nginx
    participant FastAPI-Server
    participant InterNetNews
    participant PostgreSQL

    Browser->>Frontend-nginx: GET localhost:4000/imls/
    Frontend-nginx->>Browser: index.html and the code of the React app
    Browser->>Frontend-nginx: API calls to /api/
    Frontend-nginx->>FastAPI-Server: Passes the API calls on
    FastAPI-Server->>InterNetNews: Reads and posts the metadata cards
    InterNetNews->>FastAPI-Server: Metadata response
    FastAPI-Server->>PostgreSQL: Subscribed channels and saved cards
    FastAPI-Server->>Frontend-nginx: API Data response
    Frontend-nginx->>Browser: API Data response
```

- **InterNetNews (INN)**: Backend storage for metadata articles (NNTP newsgroups).
- **FastAPI Server** (`server/`): Python 3.13+ middleware connecting INN to the frontend.
- **Node database** (`ome-db`): PostgreSQL for the subscribed channels and the saved cards.
- **Frontend** (`frontend/`): React user interface. nginx serves it on port 4000 under `/imls/`. See `frontend/README.md`.

## Code Quality — Always Run pre-commit

**Always run `uvx pre-commit run --all-files` after making any code changes.**

```bash
uvx pre-commit run --all-files
```

This project uses [`pre-commit`](https://pre-commit.com) to enforce formatting, linting,
and correctness. The hooks include:

| Hook | Purpose |
|------|---------|
| `pre-commit-hooks` | AST checks, trailing whitespace, file validation, case conflicts |
| `auto-walrus` | Walrus operator optimizations using Python := assignment expressions |
| `codespell` | Spell checking |
| `ruff` | Python linting and formatting (configured in `pyproject.toml`) |
| `rumdl` | Markdown linting |
| `pyproject-fmt` | `pyproject.toml` formatting |
| `validate-pyproject` | `pyproject.toml` validation |
| `uv-pre-commit` | `uv.lock` file updates |
| `eslint` (local) | ESLint on `frontend/**/*.ts(x)` files, same config as `npm run lint:ts` |

The `eslint` hook uses the packages in `frontend/node_modules`, so run
`cd frontend && npm ci` once (see Setup). Without them this hook fails with a hint.
pre-commit.ci cannot install those packages and skips this hook, so the `front-end` job
in `.github/workflows/ci.yml` runs the same check on every pull request.

### Setup

```bash
uv sync --group dev
uv tool install pre-commit
pre-commit install
cd frontend && npm ci  # for the eslint hook
```

## Python Conventions

- **Python >= 3.13** is required (`requires-python = ">=3.13"`).
- Use [`uv`](https://docs.astral.sh/uv) for all package management.
- Follow [Ruff](https://docs.astral.sh/ruff/) rules (see `tool.ruff` setting in `pyproject.toml`).
- Use [Pydantic](https://docs.pydantic.dev/) `BaseModel` for all data models.
- Use `MappingProxyType` for immutable dict class attributes (as required by `ruff rule RUF012`).
- Raise `NotImplementedError` with a message variable: `msg = "..."; raise NotImplementedError(msg)`
  (as required by `ruff rule EM101`).
- **Do not use `from __future__ import annotations`** in Pydantic model files that contain
  `datetime` fields — ruff rule `TC003` flags the runtime `datetime` import as needing a
  type-checking-only block, which breaks Pydantic's runtime validation. Omit the future
  import and let Python >= 3.13 handle the annotations natively.
- Avoid where possible variables that can be polymorphic with `None` as in `s: str | None`.
- Use assignment expresstions (:=) where it makes sense.
- Prefer the use of `httpx2.AsyncClient()` instead of `httpx2.Client()`.
- The variable name `client` is unclear so instead use `httpx_async_client`, `nntp_client`, etc.

## Plugin Architecture

Plugins live in `server/plugins/<plugin_name>/` and connect external OER data sources to OME.
Each plugin inherits from `OMEPlugin` (defined in `server/plugins/ome_plugin.py`) and transforms
source-specific data into standardized `EducationResource` objects.

See `.github/skills/plugin.md` for step-by-step instructions on creating a new plugin.

Key files:

- `server/plugins/ome_plugin.py` — Base `OMEPlugin` class and `EducationResource` model.
- `server/get_ome_plugins.py` — Discovers and loads all plugins at runtime.
- `server/plugins/README.md` — Plugin architecture documentation.
- `server/plugins/eric/` — The most advanced plugin; use as the reference implementation.

## Running Locally

```bash
docker compose build
docker compose up
open http://localhost:4000/imls/
```

The API is on <http://localhost:5001/docs>. See `CONTRIBUTING.md` for the Python tests.

## Documentation

- Project docs: <https://iskme.github.io/Open-Metadata-Exchange>
- Issue tracker: <https://github.com/ISKME/Open-Metadata-Exchange/issues>
- Source: <https://github.com/ISKME/Open-Metadata-Exchange>
- License: GNU Affero General Public License v3.0
