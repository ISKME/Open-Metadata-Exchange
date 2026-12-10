# Run a production node

This guide is for a library that runs an OME node for real use, with the OME app and its own
DSpace repository. It only describes what the code of this repository supports. What is not
built yet is listed in [Not built yet](#not-built-yet), so you know what you must solve
yourself.

Read [INSTALL.md](INSTALL.md) first: it explains `config.json`, the peers and the node
database. [FIREWALL.md](FIREWALL.md) explains how to open the NNTP port only for your peers.

## What runs

A node is the four services of `docker-compose.yml` that start without a profile:

| Service          | What it is                                                    | Port on the host |
| ---------------- | ------------------------------------------------------------- | ---------------- |
| `nntp-server`    | INN, the news server that exchanges the cards with the peers   | 1119             |
| `ome-db`         | PostgreSQL, the database of the node                          | none             |
| `fastapi-server` | The API                                                       | 5001             |
| `imls-react`     | nginx with the OME app, `ome.js` and a proxy to the API       | 4000             |

The services `dspace`, `dspace-db` and `dspace-solr` (profile `dev`) are a DSpace to test
with. A production node uses the DSpace of the library instead.

You run the node from a checkout of this repository with `docker-compose.yml`, and you build the images on the server: this repository
has no workflow that publishes images. The image of `fastapi-server` holds no code. `docker-compose.yml`
mounts `server/`, `static/` and `templates/` from the checkout.

## Before you start

- A Linux server with Docker and Docker Compose v2, and a DNS name for the node, for
  example `node.example.org`.
- A web server or proxy that gives that name HTTPS. This repository has none, see
  [HTTPS](#https).
- `config.json` and `ome_db_password` next to `docker-compose.yml`, see
  [INSTALL.md](INSTALL.md).
- Your DSpace, with its REST API, OAI-PMH and SWORD v2 on. See
  [the DSpace test repository](INSTALL.md#dspace-test-repository-development-only) for the
  version that OME is tested against.
- [uv](https://docs.astral.sh/uv/) on the server, to run `publish_collection.py`.

## The settings

The node reads its settings from two places.

`config.json` is mounted as the secret `ome_config`. At start, the API container turns it into
an `.env` file inside the container with `env.j2`:

| In `config.json`           | Variable of the API                                | What it does                                       |
| -------------------------- | -------------------------------------------------- | -------------------------------------------------- |
| `cms_plugin`               | `CMS_PLUGIN`                                       | The plugin of the node, for DSpace `server.plugins.dspace.plugin.DSpacePlugin` |
| `nntp_user`                | `NNTP_USER`, `NNTP_PASSWD`                         | The account the API uses on INN                   |
| `dspace.server_url`        | `DSPACE_SERVER_URL`                                | Where the API reaches DSpace                       |
| `dspace.public_server_url` | `DSPACE_PUBLIC_SERVER_URL`                         | The `dspace.server.url` of DSpace, when it is another address |
| `dspace.oai_url`           | `DSPACE_OAI_URL`                                   | Only when OAI-PMH is not under `server_url`        |
| `dspace.collection_handle` | `DSPACE_COLLECTION_HANDLE`                         | The collection that OME reads and saves into       |
| `dspace.handle_prefix`     | `DSPACE_HANDLE_PREFIX`                             | Needed to publish `hdl.handle.net` links           |
| `dspace.newsgroup`         | `DSPACE_NEWSGROUP`                                 | The channel of your library                        |
| `dspace.site_name`, `dspace.logo`, `dspace.librarian_contact` | `DSPACE_SITE_NAME`, `DSPACE_LOGO`, `DSPACE_LIBRARIAN_CONTACT` | The name, logo and contact of your library in OME |
| `dspace.deposit_email`, `dspace.deposit_password` | `DSPACE_DEPOSIT_EMAIL`, `DSPACE_DEPOSIT_PASSWORD` | The account that saves cards into DSpace |

INN reads `organization`, `hostname`, `peers`, `nntp_user`, `nntp_debug_user`,
`local_newsgroups` and `dspace.newsgroup` from the same file. "The DSpace plugin" in
[INSTALL.md](INSTALL.md) explains each `dspace` key.

`docker-compose.yml` gives the API three more variables:

- `INN_SERVER_NAME`: the host of INN, `nntp-server`. It becomes `NNTP_SERVER`.
- `OME_DATABASE_URL`: the node database, `postgresql://ome@ome-db:5432/ome`, without a password.
- `OME_DB_PASSWORD_FILE`: the file with the password, the secret `ome_db_password`.

The variables in `.env` next to `docker-compose.yml` (`DSPACE_HOST`, `DSPACE_VER` and the other
`DSPACE_*`) are only for the test DSpace of the profile `dev` and for the scripts in
`scripts/`. The API container does not read that file: it renders its own `.env` from `env.j2`
and `config.json`. CORS, a rate limit and the log level of the API have no setting.

## Start the node

```sh
docker compose build
docker compose up -d --wait --wait-timeout 120
```

`--wait` waits until every service runs and `fastapi-server` passes its healthcheck: a request
to `/openapi.json`. When the command fails, read the log of the API:

```sh
docker compose ps
docker compose logs --tail=100 fastapi-server
```

The API container starts `fastapi dev`, which watches the files and reloads. To run the API
without that, give `fastapi-server` the command `fastapi run` in a file
`docker-compose.override.yml` next to `docker-compose.yml`. Docker Compose reads it with
`docker-compose.yml`:

```yaml
services:
  fastapi-server:
    command: ["uv", "run", "--env-file=.env", "fastapi", "run", "--host=0.0.0.0", "server/main.py"]
```

`fastapi run` listens on port 8000 too, so the rest stays the same.

## HTTPS

nginx in `imls-react` only speaks HTTP, on port 4000 of the host. Put a web server or proxy with
HTTPS in front of it, for `https://node.example.org/`:

- Pass every path on to `http://127.0.0.1:4000`, and keep the `Host` header of the browser.
  FastAPI builds the links on its pages, such as `/channels`, with that host. Those links still
  start with `http://`, see [Not built yet](#not-built-yet).
- The app is then on `https://node.example.org/imls/`, the script for a CMS page on
  `https://node.example.org/imls/ome.js`, and the API on `https://node.example.org/api/`.
- A CMS page on HTTPS can only load `ome.js` over HTTPS. OME calls the API on the address that
  served `ome.js`, so the whole node needs HTTPS.

`docker-compose.yml` publishes port 4000 and the API on port 5001 on every address of the
host. Docker publishes ports past UFW and firewalld, so `ufw deny` does not close them (see
[FIREWALL.md](FIREWALL.md)). Close 5001 and 4000 to the internet on your router or with an
nftables rule as in FIREWALL.md, and let only the proxy reach port 4000.

## The node database

The data is in the Docker volume `ome_pgdata` (`<project>_ome_pgdata` in `docker volume ls`).

### Make a backup

```sh
dump="ome-$(date +%F-%H%M).dump"
docker compose exec -T ome-db pg_dump -U ome -d ome -Fc > "$dump" \
  && docker compose exec -T ome-db pg_restore -l < "$dump" > /dev/null \
  && echo "Backup OK: $dump"
```

`pg_restore -l` reads the table of contents of the dump, so an empty or broken file fails
there. Only trust a backup when the command prints `Backup OK`. Keep a copy of the backups on
another machine.

### Restore a backup

A restore replaces all data of the node database: the saved cards and the subscriptions. Stop
the API, make the database again, restore the dump in one transaction and start the API:

```sh
dump=ome-2026-12-10-0300.dump
docker compose stop fastapi-server \
  && docker compose exec -T ome-db dropdb -U ome --if-exists ome \
  && docker compose exec -T ome-db createdb -U ome ome \
  && docker compose exec -T ome-db pg_restore -U ome -d ome --single-transaction --exit-on-error < "$dump" \
  && docker compose up -d --wait --wait-timeout 120 fastapi-server
```

When a step fails, the next ones do not run. If `pg_restore` fails, the database stays empty
and the API stays stopped: restore another dump.

## Update the node

Make a backup first. The update only goes on when the backup is good:

```sh
dump="ome-before-update-$(date +%F-%H%M).dump"
docker compose exec -T ome-db pg_dump -U ome -d ome -Fc > "$dump" \
  && docker compose exec -T ome-db pg_restore -l < "$dump" > /dev/null \
  && git pull \
  && docker compose build \
  && docker compose up -d \
  && docker compose restart fastapi-server \
  && docker compose up -d --wait --wait-timeout 120
```

`docker compose up -d` starts again every service whose image or settings changed. The code of
the API comes from the checkout, not from its image, so `up -d` does not start `fastapi-server`
again when only the code changed. `fastapi dev` reloads by itself, but with the `fastapi run`
override nothing reloads, so the update restarts it.

When FastAPI starts, it applies the files in `server/migrations/` that the database does not
have yet, in one transaction: a failing file leaves the database as it was. The API then does
not answer. Under `fastapi dev` its container stays up, under `fastapi run` it stops. Either
way the last command fails, and the log of the API shows the error:

```sh
docker compose logs --tail=100 fastapi-server
```

See [server/migrations/README.md](server/migrations/README.md).

After a change in `config.json`, a restart is enough: `docker compose restart`.

## Connect your DSpace

### On DSpace

- **OAI-PMH:** OME reads the collection through OAI-PMH. New items only show up there after
  `[dspace]/bin/dspace oai import`, so run it after new items, for example from cron.
- **SWORD v2:** OME saves cards through SWORD v2. Turn it on with
  `swordv2-server.enabled = true` in the DSpace config.
- **The deposit account:** make an EPerson for OME, and put it in the Submitters group of the one
  collection that OME saves into. Never use an administrator. A collection with a review
  workflow works too: the saved item then waits for review.
- **The address:** the API must reach the REST API of DSpace on `dspace.server_url`, for example
  `https://repository.example.org/server`. The plugin asks the REST API for the address of the
  DSpace website (`dspaceUI`), so the links to items need no setting.

For the test DSpace of the profile `dev`, `scripts/dspace_bootstrap.py` does the collection and
the deposit account for you. It only works on that DSpace.

### On the node

Put the plugin and a `dspace` block in `config.json`, as "The DSpace plugin" in
[INSTALL.md](INSTALL.md) shows, with the address of your DSpace and the deposit account. Then
restart the node.

To publish the items that are in the collection already, run `publish_collection.py` from the
checkout on the server. It skips items it published before, items that came from OME and items
without `dc.identifier.uri`:

```sh
uv run python -m server.plugins.dspace.publish_collection \
    --oai-url https://repository.example.org/server/oai/request \
    --collection 123456789/2 --dry-run
```

Drop `--dry-run` to post them. It posts to the API on `http://localhost:5001` (`--api-url` for
another address), and keeps the
handles it published in `dspace_published.json` in the folder where it runs. See
[the DSpace plugin](server/plugins/dspace/README.md).

### The OME page in the DSpace UI

DSpace does not allow a script in a page, so the DSpace UI needs a page for OME. `cms/dspace`
adds it to the source of the DSpace UI (dspace-angular) and builds it:

- `ome-page.component.ts`: the page `/ome`, with the element that OME starts in.
- `ome.menu.ts`: the link "OME" in the menu.
- `add-ome.mjs`: adds the route, the menu link and its label to the source. It stops with an
  error when it does not find the lines it expects. It is tested with the version of
  [the DSpace test repository](INSTALL.md#dspace-test-repository-development-only).
- `config.prod.yml`: loads `ome.js` from the node through the theme.

If you run the DSpace UI as DSpace ships it, build this image with the version of your DSpace,
and run it with the settings of your DSpace in place of your UI:

```sh
docker build --build-arg DSPACE_VERSION=dspace-10.1 -t ome-dspace-ui cms/dspace
```

Set the address of `ome.js` with the variable `DSPACE_THEMES_0_HEADTAGS_0_ATTRIBUTES_SRC`, for
example `https://node.example.org/imls/ome.js`. The service `dspace-ui` in `docker-compose.yml`
shows the other variables. It depends on the test DSpace, so it does not start on its own.

If your DSpace UI has changes of its own, make the same changes in its source: copy the two
`.ts` files, make the changes of `add-ome.mjs`, and add the script tag of `config.prod.yml` to
your theme with the address of your node.

## Not built yet

- **No compose file for production.** `docker-compose.yml` is the setup for development.
- **No HTTPS.** nginx in `imls-react` only listens on HTTP.
- **No volume for INN.** The articles of INN live in the container of `nntp-server`. When that
  container is removed or made again (`docker compose down`, or `up` after its image changed),
  its articles are gone.
- **No login on the API.** Everyone who reaches the API can publish, save into your DSpace and
  subscribe. FastAPI accepts requests from every origin (CORS).
- **No published images.** You build them on the server from a checkout.
- **No setting for `data-cms-url`.** The footer of the app on the node only links to the
  website of the library when you add `data-cms-url` to `index.html` in the image yourself.
- **HTTPS links from FastAPI.** Behind an HTTPS proxy the links on the pages of FastAPI, such
  as `/channels`, start with `http://`. nginx in `imls-react` sends
  `X-Forwarded-Proto: $scheme`, which is `http`, and uvicorn only trusts forwarded headers from
  `127.0.0.1` and `::1`. It would need nginx to pass on the `X-Forwarded-Proto` of the proxy,
  and FastAPI to run with `--forwarded-allow-ips` set to the address of nginx.
- **Not tested:** a node behind HTTPS, and the DSpace UI image against another version than
  the one of [the DSpace test repository](INSTALL.md#dspace-test-repository-development-only).
