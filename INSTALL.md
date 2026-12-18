# OME Installation

## Before you install

You will need the following:

1. At least one OME peer node that has agreed to allow you to peer with them.
1. Make sure that the peer can access your node
   1. IP address reachable from the outside by the peer.
   1. Port 119 (and 563) is unblocked for the peer.
   1. Port 119 on the host forwarded to port 1119, where Docker is listening.
   1. Only your peers can reach that port. Docker publishes it past UFW and firewalld:
      see [FIREWALL.md](FIREWALL.md).

## Peering Configuration

Copy `config.json.example` to `config.json` and edit it. On a server, it goes next to `compose.yaml`
(see [Start the node](#start-the-node)); for development, in the root of the repository, next to
`docker-compose.yml`. It is not baked into the images:
Docker Compose mounts it at runtime as the `ome_config` secret, so after editing it you only need
to restart the containers, not rebuild them. The contents of the file should look as follows:

```json
{
    "organization": "ACME Org",
    "hostname": "nntp.ome.acme.org",
    "peers": [
        {
            "name": "widget",
            "dns_name": "nntp.ome.widget.org"
        }
    ],

    "nntp_user": {
        "username": "someusername",
        "password": "somepassword"
    },

    "nntp_debug_user": {
        "username": "debug_username",
        "password": "debug_password"
    },
    "local_newsgroups": [
        "ome.odisee"
    ],
    "cms_plugin": "server.plugins.qubes.plugin.QubesPlugin"
}
```

| **Variable**               | **Value type**                               | **Comment**                                                            |
|----------------------------|----------------------------------------------|------------------------------------------------------------------------|
| organization               | Name of your organization                    |                                                                        |
| hostname                   | publicly resolvable hostname                 |                                                                        |
| peers                      | List of peers                                | At least one, preferably two                                           |
| peers[i].name              | Short name of the peer                       | One word: letters, digits, `-`, `_` or `.`. INN refuses a space.       |
| peers[i].dns\_name         | hostname of the peer                         |                                                                        |
| peers[i].port              | optional                                     | Port to send articles to. Default 119                                  |
| peers[i].incoming\_ip      | optional, IP address                         | Only when the peer connects from another address than its `dns_name`, for example behind a NAT gateway. Ask the peer.[^1] |
| nntp\_user                 |                                              | The username/password that the FastAPI backend uses to connect to NNTP |
| nntp\_user.username        | username                                     |                                                                        |
| nntp\_user.password        | password                                     |                                                                        |
| nntp\_debug\_user          |                                              | you can use this with a NNTP reader to access the NNTP directly        |
| nntp\_debug\_user.username | debugging username                           |                                                                        |
| nntp\_debug\_user.password | debugging password                           |                                                                        |
| cms_plugin                 | optional, python classpath for the plugin for your CMS | e.g. server.plugins.qubes.plugin.QubesPlugin. Leave it out without a CMS |
| local\_newsgroups          | optional list of strings                     | Newsgroups to create locally when the NNTP server starts. For example, `["ome.odisee"]` |
| dspace.newsgroup           | optional, newsgroup name                     | The channel of the DSpace plugin. Also created when the NNTP server starts |
| innfeed                    | optional                                     | How innfeed retries a peer that cannot be reached. Whole seconds, at least 1; initial not above max, or the NNTP container does not start |
| innfeed.initial\_reconnect\_time | seconds                                | First wait before a retry, doubled after each failure. Default 30      |
| innfeed.max\_reconnect\_time | seconds                                    | Longest wait between retries. Default 3600                             |

[^1]: The IP address that is seen inside your Docker container might be NATted. e.g., 172.21.0.1, the gateway of the docker network.

## Start the node

[`deploy/compose.yaml`](deploy/compose.yaml) runs a node from the published images, so the server
needs no source code and builds nothing. (`docker-compose.yml` in the root is for development.)

1. Copy `deploy/compose.yaml` to a folder on the server and put your `config.json` next to it.
1. Start the node: `docker compose up -d`. The website and the API are on port 80,
   the peers connect to port 1119.
1. Update to the latest release: `docker compose pull && docker compose up -d`.

The images follow the tag `stable`, the latest release. Settings go in a `.env` file next to `compose.yaml`:

| **Variable**    | **Default**                | **Comment**                                       |
|-----------------|----------------------------|---------------------------------------------------|
| `OME_VERSION`   | `stable`                   | A release such as `2026.11.25` to stay on it       |
| `OME_REGISTRY`  | `ghcr.io/odisee-ome-2627`  | Where the images come from                        |
| `OME_CONFIG`    | `./config.json`            | Path to `config.json`                             |
| `OME_HTTP_PORT` | `80`                       | Port of the website and the API                   |
| `OME_NNTP_PORT` | `1119`                     | Port for the peers                                |

To update automatically, start the node with `docker compose --profile autoupdate up -d`.
[Watchtower](https://github.com/nicholas-fedor/watchtower) then checks every hour for a new `stable`
image. It is off by default: it needs access to the Docker socket (root on the host),
and it does not check who published an image.

## Data

INN keeps its data in two Docker volumes, so a new image or `docker compose down` keeps it:

| Volume       | Folder in the container | What is in it                                                   |
|--------------|-------------------------|-----------------------------------------------------------------|
| `nntp-db`    | `/var/lib/news`         | The newsgroups (`active`) and the history of every article      |
| `nntp-spool` | `/var/spool/news`       | The articles, their overview, and the backlog for unreachable peers |

INN never removes an article of a newsgroup (`expire.ctl`). 100,000 metadata cards take about 1 GB.

The config is not in a volume: it is made again from `config.json` at every start.
`docker compose down --volumes` deletes all articles. To keep the data in a folder of your own
(for example on a NAS), use a host folder instead, such as `./data/nntp-db:/var/lib/news`:
an empty folder is filled at the first start.

## The node database

Every node has its own PostgreSQL (`ome-db`) for state that never goes over
NNTP: which cards were saved or published under which CMS ID, and which
channels the library subscribes to. FastAPI opens it at start and applies the SQL files in
`server/migrations/` that are new. Without `OME_DATABASE_URL` FastAPI starts
without it.

Its password is the Docker secret `ome_db_password`, a file next to
`config.json` that is never in git. Create it once:

```sh
openssl rand -base64 24 > ome_db_password
```

```sh
docker compose up -d ome-db                                   # start
docker compose exec ome-db psql -U ome -d ome                 # inspect, \dt lists the tables
docker compose down && docker compose up -d                   # the database stays
docker compose rm -sf ome-db \
  && docker volume rm "$(docker compose config | sed -n 's/^name: //p')_ome_pgdata"   # reset: empty database
```

The reset only removes the volume `ome_pgdata` of this compose project, named after the
project (`docker compose config` shows the name on its first line).

`ome-db` publishes no port. FastAPI reaches it over the compose network, and
`psql` runs inside the container. The tests use a throwaway database of their
own, so they never touch the data of the node:

```sh
docker run -d --rm --name ome-db-test -e POSTGRES_DB=ome -e POSTGRES_USER=ome \
  -e POSTGRES_PASSWORD=ome -p 127.0.0.1:15432:5432 postgres:18
OME_DATABASE_URL=postgresql://ome:ome@127.0.0.1:15432/ome uv run pytest tests/test_db.py
docker stop ome-db-test
```

Without `OME_DATABASE_URL` those tests are skipped.

## Backend

### Plugin

`cms_plugin` in `config.json` chooses the plugin of the node: the class that reads the
metadata of your library system and, for DSpace, saves cards into it. The backend gets it as
`CMS_PLUGIN`. Without it the node runs the generic plugin and has no channel of its own. See
[the OME plugins](server/plugins/README.md), and [the DSpace plugin](#the-dspace-plugin) for a
DSpace repository.

## Frontend

The node serves the OME app on `/imls/`, and `/imls/ome.js` for a page of your own CMS. See
[frontend/README.md](frontend/README.md).

### Integration into your platform

A library shows OME inside a page of its own CMS or library system. The node serves the
script, the page only needs an element and a script tag:

```html
<div data-ome data-base-path="/ome">Loading OME. If this stays, the OME node could not be reached.</div>
<script type="module" src="https://node.example.org/imls/ome.js"></script>
```

- OME replaces the text in the element when it starts, or says that it could not load. The
  reason is then in the console of the browser. The text only stays when `ome.js` itself did
  not load.
- `data-base-path` is the path of that page. Every path under it must show the same page,
  so links and deep links into OME work (a rewrite rule, or a route like `/ome/**`).
- Add a link to that page in the menu of the CMS, as for any other page. OME does not change
  the menu of the page around it.
- OME calls the API of the node that served `ome.js`. Set `data-api-url` only for another node.
- OME leaves the page around it alone: no header or footer of its own, and its styles only apply
  inside the element (its `<style>` tags go to `<head>`, its popups to `<body>`). It loads its
  code, styles and icons only from the node.
- With a Content Security Policy, allow the node in `script-src`, `style-src`, `connect-src`
  and `img-src`, plus `data:` in `img-src`. Thumbnails of other libraries can be on any site,
  so add `https:` to `img-src` to show them. OME adds `<style>` tags, so either allow `'unsafe-inline'` in `style-src` or
  give the element `data-nonce` with the nonce of the page.
- A page that adds the element later, such as a single-page app, works too: OME starts when the
  element appears and stops when it goes.
- OME has an accessibility statement and a privacy statement under its own path, such as
  `/ome/accessibility` and `/ome/privacy`. Inside a CMS they have no link of their own, because the
  footer belongs to the CMS. Link to them from the accessibility statement and the privacy policy
  of the library website, or from its footer next to them.
- The app on a node (`/imls/`) has `noindex` and the node has a `robots.txt` that keeps out
  `/api/` and the API docs. On a CMS page the library decides if search engines index OME, as for
  any other page.

DSpace does not allow a script in a page, so it needs a route. `cms/dspace` builds the DSpace UI
with a page `/ome`, a link "OME" in its menu, and loads `ome.js` through its theme config. See
[the DSpace UI with OME](#the-dspace-ui-with-ome).

## DSpace test repository (development only)

A local DSpace to test OME against. It only starts with the profile `dev`. Its version is
`DSPACE_VER`, by default `dspace-10.1` (`docker-compose.yml` and `.env.example`): OME is tested
against DSpace 10.1.
It needs about 2 GB of free Docker memory and port 8080. Put the DSpace variables from
`.env.example` in `.env` before the first start.

```sh
docker compose --profile dev up -d     # start OME and DSpace
docker compose --profile dev --profile dspace-ui up -d   # also the DSpace UI
docker compose --profile "*" down      # stop everything, the volumes stay
docker compose --profile "*" down -v   # stop and delete all volumes
```

`down -v` deletes every volume of the project: the DSpace data and also the node database
(`ome_pgdata`). The INN articles have no volume: they are gone after every `down`, with or
without `-v`.

### Admin, collection and deposit account

Run this after every fresh start. It is safe to run again.

```sh
uv run --env-file .env scripts/dspace_bootstrap.py
```

It creates the admin, the collection `Course material` in the community `OME test`, and the
deposit account that OME saves with. Put the two lines it prints in `.env`.

### Test items

Fill the collection after the bootstrap. It is safe to run again: items that are already
there are skipped.

```sh
uv run --env-file .env scripts/seed_dspace.py              # the open set in seed/open
uv run --env-file .env scripts/seed_dspace.py seed/local   # course material, never in git
```

`seed/open/manifest.json` shows the format. Only `id`, `title` and `licence` are required, and `id`
must never change. A `file` (PDF, EPUB, dataset) is uploaded with the item, a `url` is only a link.
Put course material and its files in `seed/local/`, which is in
`.gitignore`. The script runs `dspace oai import` at the end, so OME sees the new items.

### URLs

On a server, set `DSPACE_HOST` in `.env` to its public address before the bootstrap and the
seed. Every item stores the link to its page, and other nodes open it, so items made with
`localhost` keep that link. Use `localhost` below on your own machine.

- REST API: `http://localhost:8080/server/api`
- OAI-PMH, where OME reads: `http://localhost:8080/server/oai/request?verb=Identify`
- SWORD v2, where OME saves: `http://localhost:8080/server/swordv2/servicedocument`
- DSpace UI, only with the profile `dspace-ui`: `http://localhost:4001`, with OME at
  `http://localhost:4001/ome`

New items only show up in OAI-PMH after
`docker compose --profile dev exec dspace /dspace/bin/dspace oai import`.

### The DSpace UI with OME

The profile `dspace-ui` builds the DSpace UI from its source with one extra page, `/ome`,
and a link to it in the menu (`cms/dspace`). The first build takes about 15 minutes and 4 GB of Docker memory.
`cms/dspace/config.prod.yml` loads `ome.js` from the node on `http://localhost:4000` (the
frontend container, not `npm run start`). For another node, set
`DSPACE_THEMES_0_HEADTAGS_0_ATTRIBUTES_SRC` to its `ome.js` in the `environment` of the
`dspace-ui` service. After a change
in `cms/dspace`, start with `--build`.

### The DSpace plugin

To publish items from this DSpace on your node, set the plugin in your local `config.json`:

```json
"cms_plugin": "server.plugins.dspace.plugin.DSpacePlugin"
```

The plugin reads DSpace through OAI-PMH and saves through SWORD v2. Add a `dspace` block to
the same `config.json`:

```json
"dspace": {
    "server_url": "http://dspace:8080/server",
    "public_server_url": "http://localhost:8080/server",
    "handle_prefix": "123456789",
    "collection_handle": "123456789/2",
    "newsgroup": "ome.example",
    "site_name": "Example Library",
    "logo": "https://example.org/logo.png",
    "librarian_contact": "librarian@example.org",
    "deposit_email": "deposit@ome.test",
    "deposit_password": "change-me"
}
```

`env.j2` turns every key into a `DSPACE_*` variable for the backend (`server_url` becomes
`DSPACE_SERVER_URL`, and so on). Every setting has a default, so a node without a `dspace`
block still starts.

- `server_url` is where the backend reaches DSpace. Inside Docker that is `dspace:8080`, not
  `localhost`. The plugin reads OAI-PMH at `<server_url>/oai/request`; add `oai_url` only
  when your OAI-PMH endpoint is somewhere else.
- `collection_handle` is the collection that is read and saved into. Use the handle that the
  bootstrap printed.
- `collection_uuid` is optional: the UUID of that same collection. Without it, Save refuses a
  card when any item in the whole DSpace already has its link. With it, only items in this
  collection count. Set it when several libraries share one DSpace.
- `newsgroup`, `site_name`, `logo` and `librarian_contact` are your library's own: the values
  above are placeholders. `newsgroup` is required on a node whose `cms_plugin` is the DSpace
  plugin: the Explore page takes the first newsgroup of the node's own plugin. The news
  server creates this group at start-up, so fill in the name only here. Do not add it to
  `local_newsgroups` as well: that list is for the channels of other libraries. Without
  `site_name`, `logo` and `librarian_contact` the defaults of `OMEPlugin` apply.
- `handle_prefix` is your DSpace's handle prefix. It is optional and only needed to publish
  `hdl.handle.net` links.
- `public_server_url`, `deposit_email` and `deposit_password` are only needed to save cards
  from other libraries into this DSpace (`POST /api/channel/{name}/save`). The plugin
  deposits them through SWORD v2 into the collection of `collection_handle`. Use the deposit
  account that the bootstrap created (`DSPACE_DEPOSIT_EMAIL` and `DSPACE_DEPOSIT_PASSWORD`
  in `.env`), never the admin.
- `public_server_url` is DSpace's own `dspace.server.url`: `http://${DSPACE_HOST}:8080/server`
  in `docker-compose.yml`. SWORD only knows the collection under that address, so the
  plugin sends the deposit to `server_url` with the host of `public_server_url`. Leave it
  out when `server_url` already is that address.

See `server/plugins/dspace/README.md`.
