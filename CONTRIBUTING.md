# Contributing

All community interactions should be aligned with our Code of Conduct.

We appreciate your interest in this project and look forward to collaborating around
respecful issues and pull requests.

The repository uses three tools that contributors will need to interact with:

1. [`uv`](https://docs.astral.sh/uv): Python package and project manager
2. [`pre-commit`](https://pre-commit.com): Framework for pre-commit hooks
3. [`Docker Desktop`](https://www.docker.com/products/docker-desktop): Containerization software

## uv

To isolate this project from other projects that use Python, we encourage you to create
a [`venv`](https://docs.python.org/3/library/venv.html) with the commands:

```bash
uv --python=3.13 venv
source .venv/bin/activate
uv pip install --upgrade pip
pip install --editable .
```

## pre-commit

We use [`pre-commit`](https://pre-commit.com) to format, lint, and test files in this
project so we strongly encourage contributors to:

```bash
uv tool install pre-commit  # or brew install pre-commit
pre-commit install
```

## Docker Desktop

This project requires that a current version of `Docker Desktop` is properly installed.

## Frontend packages

The npm packages in `frontend/` are kept up to date like this:

* Dependabot opens one pull request a week with all minor and patch updates, and a separate
  pull request for each major update. It waits 7 days after a release.
* The `front-end` job in `.github/workflows/ci.yml` runs `npm audit --audit-level=high`. A pull
  request fails when any frontend package, also a dev tool, has a high or critical
  vulnerability. `npm update <package>` often fixes it within the allowed versions.
* The same job prints `npm outdated` as a report. It does not fail on outdated packages.
* A package that the code in `frontend/src` imports belongs in `dependencies`, not in
  `devDependencies`, so that `npm audit --omit=dev` shows what ends up in the browser.

Dependabot skips these major updates in `.github/dependabot.yml` on purpose. Remove the entry
when the reason is gone:

* React 19: `ckeditor4-react` only supports React 18
* video.js 9 and later: `videojs-hls-quality-selector` only works with video.js 8
* `@grapesjs/react` 2 and grapesjs 0.23: `@grapesjs/react` 2 depends on React 19 itself and
  only supports grapesjs 0.22
* ESLint 10: `eslint-config-airbnb-extended`, `eslint-plugin-react`, `eslint-plugin-import` and
  `eslint-plugin-jsx-a11y` only support ESLint 9, and `eslint-plugin-react` crashes on ESLint 10

TypeScript 7 has no compiler API yet, and `typescript-eslint`, `ts-loader` and `ts-node` need
one. In `frontend/package.json`, `typescript` is therefore an npm alias of
`@typescript/typescript6`, which gives these tools the API of TypeScript 6, and
`@typescript/native` is TypeScript 7, whose `tsc` is the one `npm run typecheck` uses.
Dependabot skips `typescript` 6.1 and later, so that it does not replace the alias. Remove the
alias and that entry when these three tools support TypeScript 7.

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
