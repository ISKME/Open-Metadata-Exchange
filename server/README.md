# OME FastAPI server

## The API of an OME node

Transport: Network News Transfer Protocol (NNTP) server (InterNetNews, INN).

Backend: FastAPI server for the API and the business logic. It keeps the subscribed channels
and the saved cards in the PostgreSQL database of the node, see "The node database" in
[INSTALL.md](../INSTALL.md).

Frontend: the OME app in React, in [`frontend/`](../frontend/README.md).

### Using Docker

Build and run a local NNTP server, the node database and the FastAPI server:

```bash
docker compose build nntp-server fastapi-server
docker compose up nntp-server ome-db fastapi-server
open http://localhost:5001  # or `xdg-open http://localhost:5001` on Linux
open http://localhost:5001/docs
```

FastAPI listens on port 8000 in its container, and Docker publishes it on port 5001 of the
host. The container runs `fastapi dev`, which reloads the server when a file in `server/`
changes, because `docker-compose.yml` mounts `server/` into the container.

If you also want the frontend service `imls-react`, use:

```bash
docker compose build
docker compose up
open http://localhost:4000/imls/
open http://localhost:5001/docs
```

### Without Docker

FastAPI connects to INN when it starts. It reads the address from `NNTP_SERVER` (default
`127.0.0.1`) and always uses port 119. The `nntp-server` container publishes INN on port 1119
of the host, not on 119, so FastAPI on the host needs an INN of its own on port 119, or a
forward from port 119 to 1119.

Copy `.env.example` to `.env` and set `NNTP_SERVER`, `CMS_PLUGIN` and, if you have a
database, `OME_DATABASE_URL`. `uv run` only reads `.env` with `--env-file`:

```bash
uv sync --group dev
uv run --env-file .env fastapi dev --host=0.0.0.0 --port=5001 server/main.py
open http://localhost:5001
open http://localhost:5001/docs
```

`CMS_PLUGIN` is the plugin of the node. Without it the node runs the generic plugin and has no
channel of its own. `OME_NEWSGROUPS`, a JSON object of `{"group.name": "description"}`,
optionally overrides that plugin's own newsgroups. Without `OME_DATABASE_URL` the node runs
without its database: the routes for subscriptions and the list of saved cards then answer
503.
