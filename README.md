# OME Readme

Distributed / Decentralized Network for Open Metadata Exchange

* Project: <https://www.iskme.org/open-metadata-exchange-ome>
* Documentation: <https://iskme.github.io/Open-Metadata-Exchange>

[![ci](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/ci.yml/badge.svg)](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/ci.yml)
[![ome_docs](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/sphinx.yml/badge.svg)](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/sphinx.yml)

## Install a node

To run an OME node that peers with other nodes, follow [INSTALL.md](INSTALL.md). It uses
[`deploy/compose.yaml`](deploy/compose.yaml) and the published images. Which compose file is for
what: [deploy/README.md](deploy/README.md).

The rest of this page is for development: it builds the images from the source.

## High-level "what connects to what"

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

## Run the components

Create `config.json` and the file `ome_db_password` first, see [INSTALL.md](./INSTALL.md).

```bash
docker compose build
docker compose up
open http://localhost:4000/imls/
```

`docker compose up` starts one node with four services:

* `nntp-server`: [InterNetNews](https://github.com/InterNetNews/inn) (INN), the news server
  that holds the metadata cards and exchanges them with the peers. Port 1119 on the host.
  * <https://www.isc.org/othersoftware/#INN>
  * <https://www.eyrie.org/~eagle/software/inn/docs-2.7>
  * <https://github.com/cclauss/apt-get-inn2-docker>
* `ome-db`: the PostgreSQL database of the node, for the subscribed channels and the saved
  cards. It publishes no port.
* `fastapi-server`: the [FastAPI](https://fastapi.tiangolo.com/) server, the API between INN and
  the frontend. Port 5001 on the host, with the API docs on <http://localhost:5001/docs>.
* `imls-react`: nginx with the production build of the [frontend](./frontend/README.md). Port 4000
  on the host. It serves a start page on `/`, the app on `/imls/` and the script `/imls/ome.js`
  for a CMS page, and passes `/api/`, `/docs` and `/channels` on to FastAPI.

The DSpace test repository only starts with a profile, see [INSTALL.md](./INSTALL.md).

### Frontend

To work on the frontend, run the Vite dev server. It passes `/api` on to FastAPI on port 5001.

```bash
cd frontend
npm ci
npm run start
# Wait for `VITE v… ready`
open http://localhost:4000/
```

When the `imls-react` container runs, port 4000 is taken: Vite then takes the next free port
and prints it. See [frontend/README.md](./frontend/README.md) for the tests, the build and how a
CMS page loads the app.

## Additional bits

A proof of concept of how a library website can publish to OME:
`tools/monkeyscript/BioQuestCUBES-2025-06-09.user.js` is a script for
[Tampermonkey](https://www.tampermonkey.net/). It adds a button "Share on OME" to the
publication pages of QUBES (`https://qubeshub.org/publications/...`). The button posts the
link of the page to `POST /api/publish_url` of the node on `http://localhost:4000`. That node
needs `server.plugins.qubes.plugin.QubesPlugin` as `cms_plugin`, because the plugin of the
node reads the metadata from the link.
