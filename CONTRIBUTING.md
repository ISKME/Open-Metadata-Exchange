# Contributing

All community interactions should be aligned with our Code of Conduct.

We appreciate your interest in this project and look forward to collaborating around
respecful issues and pull requests.

**Using an AI coding agent (Claude Code, Copilot, Cursor, etc.)?** Start with
[AGENTS.md](AGENTS.md) — it's the canonical instructions file for agents, and links out to
[`.github/copilot-instructions.md`](.github/copilot-instructions.md) and
[`.github/skills/plugin.md`](.github/skills/plugin.md) for deeper detail on conventions and
on adding a plugin. Run its "Before opening a pull request" checklist before opening one —
see [#285](https://github.com/ISKME/Open-Metadata-Exchange/pull/285) for why that checklist
exists. Everything below applies whether a human or an agent is doing the work.

The repository uses three tools that contributors will need to interact with:

1. [`uv`](https://docs.astral.sh/uv): Python package and project manager
2. [`pre-commit`](https://pre-commit.com): Framework for pre-commit hooks
3. [`Docker Desktop`](https://www.docker.com/products/docker-desktop): Containerization software

## uv

To isolate this project from other projects that use Python, `uv` installs the packages in
a [`venv`](https://docs.python.org/3/library/venv.html) in `.venv`, the same way CI does:

```bash
uv sync --group dev
```

Add `--group docs` to also build the documentation.

## pre-commit

We use [`pre-commit`](https://pre-commit.com) to format, lint, and test files in this
project so we strongly encourage contributors to:

```bash
uv tool install pre-commit  # or brew install pre-commit
pre-commit install
```

## Docker Desktop

This project requires that a current version of `Docker Desktop` is properly installed.

## Python tests

CI runs the tests in two jobs of `.github/workflows/ci.yml`, on Linux. The job
`inn-docker_uv` has INN and PostgreSQL as services on the runner, and runs:

```bash
uv run pytest --iterations=8 --parallel-threads=auto --ignore-gil-enabled
```

This runs each test in several threads at once, 8 times in each thread
([pytest-run-parallel](https://github.com/Quansight-Labs/pytest-run-parallel)), to find code
that is not safe in threads.

The job `peering` has no services. It runs the peering tests, which start two INN nodes of
their own in Docker that must exchange an article (see
[tests/peering/README.md](tests/peering/README.md)):

```bash
uv run pytest tests/peering -m peering -v
```

A plain `uv run pytest` skips the peering tests.

### What a test needs

* **INN on port 119.** A test module that imports the app (`server/main.py`) or the NNTP pool
  connects to INN when pytest collects it. It reads the address from `NNTP_SERVER` (default
  `127.0.0.1`) and always uses port 119.
* **A database.** The tests of the node database need `OME_DATABASE_URL` and are skipped
  without it. Use a throwaway database, never the one of your node: the tests create schemas
  of their own.
* **Docker.** `tests/test_frontend_nginx.py` starts nginx with the config of the frontend image,
  and is skipped without Docker.

Most tests need nothing of this. For example, these run on the host with `.venv` alone:

```bash
uv run pytest tests/test_dspace_save.py tests/test_schemas.py tests/test_oai_pmh.py
```

`tests/test_frontend_nginx.py` also runs on the host, with Docker:

```bash
uv run pytest tests/test_frontend_nginx.py
```

### All tests on your own machine

The `nntp-server` container publishes INN on port 1119 of the host, not on 119. The reliable
way, also on a Mac, is to run pytest in a container on the compose network, next to INN and a
throwaway database. From the root of the repository:

```bash
docker compose build nntp-server fastapi-server
docker compose up -d nntp-server
net="$(docker compose ps --format '{{.Networks}}' nntp-server)"
docker run -d --rm --name ome-db-test --network "$net" \
  -e POSTGRES_DB=ome -e POSTGRES_USER=ome -e POSTGRES_PASSWORD=ome postgres:18
until docker exec ome-db-test pg_isready -h 127.0.0.1 -U ome -d ome > /dev/null; do sleep 1; done
docker run --rm --network "$net" -v "$PWD:/app:ro" -w /app \
  -e NNTP_SERVER=nntp-server -e OME_DATABASE_URL=postgresql://ome:ome@ome-db-test:5432/ome \
  -e UV_PROJECT_ENVIRONMENT=/tmp/venv --entrypoint sh fastapi \
  -c 'uv run --frozen --group dev pytest -p no:cacheprovider'
docker stop ome-db-test
```

* `pg_isready` asks over TCP, because PostgreSQL first starts without TCP to set up the
  database. The tests only start when the database is ready.
* The container uses the image of `fastapi-server` (`fastapi`) and mounts the repository
  read-only. `UV_PROJECT_ENVIRONMENT` puts its `venv` in `/tmp`, and `-p no:cacheprovider`
  stops pytest from writing its cache into the repository.
* Add the arguments of pytest after `pytest`, for example a test file or `-k <name>`.
* `tests/test_frontend_nginx.py` is skipped in the container, because it has no Docker. Run it
  on the host.
* `test_pynntp_client` in `tests/test_ome_node.py` expects an INN with only its default
  newsgroups, as in CI. It fails against an INN that has channels.

"The node database" in [INSTALL.md](INSTALL.md) shows how to run only the database tests on the host.

## Frontend packages

The tests, lint and build of the frontend are in [frontend/README.md](frontend/README.md).

The npm packages in `frontend/` are kept up to date like this:

* Dependabot opens one pull request a week with all minor and patch updates, and a separate
  pull request for each major update. It waits 7 days after a release.
* The `front-end` job in `.github/workflows/ci.yml` runs `npm audit --audit-level=high`. A pull
  request fails when any frontend package, also a dev tool, has a high or critical
  vulnerability. `npm update <package>` often fixes it within the allowed versions.
* The same job prints `npm outdated` as a report. It does not fail on outdated packages.
* A package that the code in `frontend/src` imports belongs in `dependencies`, not in
  `devDependencies`, so that `npm audit --omit=dev` shows what ends up in the browser.
* The `front-end` job runs lint, typecheck, unit tests and the production build on every PR.
  Playwright e2e (`npm run e2e`) and the Lighthouse budget (`npm run lighthouse`) are not in
  that job's matrix and are not otherwise enforced on a PR against this repository or your
  own fork today — run them yourself before opening a frontend PR. See
  [AGENTS.md](AGENTS.md#before-opening-a-pull-request).

## Starting from scratch

Start by creating your own `fork` of the `Open-Metadata-Exchange` GitHub repository.
Substitute your GitHub username in the steps below: `<your_GitHub_username>`

* Go to <https://github.com/><your_GitHub_username>/Open-Metadata-Exchange.
* If that page already exists then you already have your own fork.
* If that page does not exist, go to <https://github.com/ISKME/Open-Metadata-Exchange> and click the `Fork` button in the upper right of the page.

Now let's switch to your terminal to create a local directory where you can make changes and submit those changes as pull requests.

* `git clone https://github.com/<your_GitHub_username>/Open-Metadata-Exchange` will make a local copy of your fork. Make sure you use `<your_GitHub_username>`!!
* `cd Open-Metadata-Exchange` # Going inside this new directory is important.
* `git remote add upstream https://github.com/ISKME/Open-Metadata-Exchange` Make sure you use `ISKME`.
* `git remote -v` to ensure that `origin` is your fork and that `upstream` is the ISKME repo.

% `git remote -v` # Should look like this…

```text
origin	https://github.com/<your_GitHub_username>/Open-Metadata-Exchange (fetch)
origin	https://github.com/<your_GitHub_username>/Open-Metadata-Exchange (push)
upstream	https://github.com/ISKME/Open-Metadata-Exchange (fetch)
upstream	https://github.com/ISKME/Open-Metadata-Exchange (push)
```

Now you can make changes to your fork (origin) and then push those changes to ISKME (upstream) for review.

```text
git checkout -b branch_for_my_changes
<make some changes>
git push
```

You should perform the `pre-commit` steps above to ensure some local testing before your work gets reviewed.

## Make a release

Releases use [calendar versioning](https://calver.org) in the format `yyyy.mm.dd`.

### Required permissions

Creating a release requires **Write** (or higher) repository access on GitHub.

### Using GitHub Actions (recommended)

1. Go to [Actions → release](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/release.yml).
2. Click **Run workflow**.
3. Enter the version in `yyyy.mm.dd` format (e.g. `2026.04.27`).
4. Click **Run workflow** to confirm.

GitHub will create a tag on `main`, generate release notes from merged pull requests since the
previous tag, and publish the release at <https://github.com/ISKME/Open-Metadata-Exchange/releases>.

In the fork `odisee-ome-2627/Open-Metadata-Exchange`, the release also gives the images of that
commit two more tags: the version and `stable` (`promote-images.yml`, nothing is built again).
After a manual release, run **Actions → promote-images** with the same version.

### Manual alternative

1. Go to <https://github.com/ISKME/Open-Metadata-Exchange/releases> and click **Draft a new release**.
2. In **Choose a tag**, type the new version (e.g. `2026.04.27`) and select **Create new tag on publish**.
3. Set **Target** to `main`.
4. Set the release title to the tag name.
5. Click **Generate release notes**.
6. Click **Publish release**.
