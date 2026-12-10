# OME frontend

The OME app: a React app where a librarian finds open educational resources that libraries
share on the network, follows their channels and saves a card into their own library. It talks
only to the API of the node (`server/main.py`).

The same build runs in two places:

- **On the node**, on its own page under `/imls/`, with a header and a footer.
- **Inside a page of a CMS**, such as DSpace, from the script `/imls/ome.js`. There it has no
  header or footer of its own.

The rules for the code, the stack and the tests are in [STYLEGUIDE.md](STYLEGUIDE.md).

## The code

`src/` follows Feature-Sliced Design, with the layers `app`, `pages`, `widgets`, `features`,
`entities` and `shared`, plus `api` for the client of the node API. The
[style guide](STYLEGUIDE.md) explains what goes in each layer and which imports are
allowed.

The app has two entry files:

- `src/main.tsx` starts the app in `index.html`, for the page on the node.
- `src/embed.ts` becomes `ome.js`. It starts the app in every element with `data-ome` on a CMS
  page (`src/startOmeInContainers.ts`).

## Run

```sh
cd frontend
npm ci
npm run start
```

The Vite dev server listens on <http://localhost:4000/>. When that port is taken, for example by
the `imls-react` container, Vite takes the next free port and prints it.

The dev server passes every request to `/api` on to FastAPI. That is
`http://localhost:5001` (`docker compose up fastapi-server`), or the address in
`REACT_APP_API_URL`:

```sh
REACT_APP_API_URL=http://localhost:5001 npm run start
```

`REACT_APP_API_URL` is the only environment variable that the build config reads
(`vite.config.ts`). It is not part of the build: the built app calls the API on the node
that serves it. Only the dev server of `npm run start` shows the component gallery on
`/dev/components`. A build leaves it out, also `npm run build:dev`.

## Test

| Command                | Checks                                                                       |
| ---------------------- | ---------------------------------------------------------------------------- |
| `npm run typecheck`    | TypeScript, `strict`                                                         |
| `npm run lint:ts`      | ESLint (`lint:ts:fix` fixes what it can)                                     |
| `npm run format:check` | Prettier, on `src/` only (`format` writes the changes)                       |
| `npm run unit`         | The unit tests with Vitest, `src/**/*.test.ts(x)`                            |
| `npm run e2e`          | The end-to-end tests with Playwright, on the production build                |
| `npm run lighthouse`   | Lighthouse CI on the production build, against the budget in `lighthouserc.cjs` |

The job `front-end` in `.github/workflows/ci.yml` runs the first four, and `npm audit`, on every
pull request to `main`. `.github/workflows/e2e.yml` runs `npm run e2e` and `npm run lighthouse`
on pull requests that change `frontend/`, in the fork `odisee-ome-2627/Open-Metadata-Exchange`.

The end-to-end tests and Lighthouse need the production build first:

```sh
npm run build:prod
npx playwright install chromium
npm run e2e
npm run lighthouse
```

Playwright has these projects (`playwright.config.ts`):

- `desktop` and `phone` (Pixel 7): the flows of every page.
- `quality`: each rebuilt page in each of its states at 320, 768 and 1024 px, with axe.
- `node`: the build under `/imls/`, as the node serves it.
- `cms`: a page of an example library on another origin loads `ome.js`, with a strict CSP.
- `dspace`: OME in the real DSpace UI. It only runs with `E2E_DSPACE_URL`.

Apart from `dspace`, the tests need no node: they play the API answers from the HAR recordings in `e2e/har/`.
[e2e/README.md](e2e/README.md) explains the tests and how to record the answers again. The
Lighthouse reports go to `lighthouse/`.

## Build

```sh
npm run build:prod
```

Vite writes the build to `build/`: `index.html`, `ome.js` and the other files in `assets/` with
a hash in their name. The code every page needs is split into a few files (`react`, `vendor`,
`app`). Home, Search and the page for an unknown path are in that code. The code of every other
page is in a file that loads when the page opens. Some pages share a file, such as the
accessibility and privacy statements. The source maps are built but not linked from the
code.

The build expects to be served under `/static/`. `Dockerfile-fe` copies it into nginx under
`/imls/`, and changes `index.html` there: `/static/` becomes `/imls/`, and the root element gets
`data-base-path="/imls"`. `ome.js` and the files it loads find each other by their own address,
so they need no change.

## The types of the API

`src/api/schema.d.ts` holds the types of the node API. It is generated from the OpenAPI of
FastAPI, so never edit it. After a change to the API, start FastAPI on port 5001 and generate it
again:

```sh
docker compose up -d fastapi-server
npm run api:types
```

## The app on a node

The image of the `imls-react` service (`Dockerfile-fe`) serves, on port 4000 in
`docker-compose.yml`:

- `/`: the start page of the node, with links to the app and the API docs.
- `/imls/`: the app. Every path under it shows the app, so links into the app work. A missing
  file under `/imls/assets/` is a 404.
- `/imls/ome.js`: the script for a CMS page, with a CORS header.
- `/api/`, `/docs`, `/redoc`, `/openapi.json`, `/channels` and `/channel/`: passed on to FastAPI.

The config of nginx is in `server_config/frontend_server/dev/etc/nginx`.

The app on the node can link to the website of the library from its footer: give the root
element in `index.html` a `data-cms-url` with the full address. The image does not set it.

## The app inside a CMS page

A CMS page loads `ome.js` from the node with a script tag, and shows OME in an element with
`data-ome` and `data-base-path`. OME then calls the API of the node that served `ome.js`.
"Integration into your platform" in [INSTALL.md](../INSTALL.md) has the snippet and the rules
for the page, such as the Content Security Policy.

DSpace does not allow a script in a page. `cms/dspace` builds the DSpace UI with a page `/ome`
that holds the element, and loads `ome.js` through its theme. With the profiles `dev` and
`dspace-ui`, that page is <http://localhost:4001/ome>. See "The DSpace UI with OME" in
[INSTALL.md](../INSTALL.md).
