# OME Readme

Distributed / Decentralized Network for Open Metadata Exchange

* Project: <https://www.iskme.org/open-metadata-exchange-ome>
* Documentation: <https://iskme.github.io/Open-Metadata-Exchange>

[![ome_ci](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/ci.yml/badge.svg)](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/ci.yml)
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
	participant FE2-on-NodeServer
	participant FastAPI-Server
	participant InterNetNews

	Browser->>FE2-on-NodeServer: GET localhost:4000/imls
	FE2-on-NodeServer->>Browser: index.html from React app
	Browser->>FE2-on-NodeServer: API calls (it's proxied in DEV mode)
	FE2-on-NodeServer->>FastAPI-Server: Forwarded API calls
	FastAPI-Server->>InterNetNews: Query as appropriate
        InterNetNews->>FastAPI-Server: Metadata response
	FastAPI-Server->>FE2-on-NodeServer: API Data response
	FE2-on-NodeServer->>Browser: API Data response
```

## Run the components

For local development and testing, start an INN2 server, a FastAPI server, and the React front end with:

```bash
docker compose build
docker compose up
open http://localhost:5001
```

* [InterNetNews](https://github.com/InterNetNews/inn) (INN) backend that houses the metadata.
  * <https://www.isc.org/othersoftware/#INN>
  * <https://www.eyrie.org/~eagle/software/inn/docs-2.7>
  * <https://github.com/cclauss/apt-get-inn2-docker>
* [FastAPI](https://fastapi.tiangolo.com/)-Server middle tier that connects the INN to the frontend.
* FE2 user interface in `frontend/` that connects to the FastAPI-Server.

### FE2 NodeServer

```bash
cd frontend
npm ci
npm run start
# Wait for `webpack x.y.z compiled successfully`
open http://localhost:4000/imls
```

## Additional bits

For those wanting to "integrate" with OERCommons (either from the
local dev environment, or - with some changes to the script - the
production environment). Install [tampermonkey](https://www.tampermonkey.net/)
if you're using Google Chrome, and then install the script that is in
`tools/monkeyscript/OERCommons.tampermonkey_script.js` so that you get
a button on OERCommons details page to export items from OERCommons
into the locally running OME. This allows you to see how you might
export - in a very proof-of-concept way - from your local library
software to the OME.
