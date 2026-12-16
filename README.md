# OME Readme

Distributed / Decentralized Network for Open Metadata Exchange

* Documentation: <https://iskme.github.io/Open-Metadata-Exchange>

[![ome_build](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/build.yml/badge.svg)](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/build.yml)
[![ome_docs](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/sphinx.yml/badge.svg)](https://github.com/ISKME/Open-Metadata-Exchange/actions/workflows/sphinx.yml)

## High Level "what connects to what"

```mermaid
sequenceDiagram
	participant Browser
	participant FE2-on-NodeServer
	participant FastAPI-Server
	participant InterNetNews

	Browser->>FE2-on-NodeServer: GET localhost:4000/
	FE2-on-NodeServer->>Browser: index.html from React app
	Browser->>FE2-on-NodeServer: API calls (it's proxied in DEV mode)
	FE2-on-NodeServer->>FastAPI-Server: Forwarded API calls
	FastAPI-Server->>InterNetNews: Query as appropriate
        InterNetNews->>FastAPI-Server: Metadata response
	FastAPI-Server->>FE2-on-NodeServer: API Data response
	FE2-on-NodeServer->>Browser: API Data response
```

## Run the components

For local development and testing, start two INN2 servers, two FastAPI servers, and two React front ends with:

Create `config.json` and the file `ome_db_password` first, see [INSTALL.md](./INSTALL.md).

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
* [Frontend](./frontend) user interface that connects to the FastAPI-Server.

### Frontend

```bash
cd frontend
npm ci
npm run start
# Wait for `VITE v… ready`
open http://localhost:4000/
```

On a node the app runs on its own page under `/imls`, with a header and footer. `data-base-path`
sets that path, and an optional `data-cms-url` links the library site from the footer. A CMS page
hosts the app with `mountOme(element, { embedded: true })`, which leaves out the header and
footer.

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
