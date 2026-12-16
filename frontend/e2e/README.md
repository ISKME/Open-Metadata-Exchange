# Flow tests

Playwright tests for today's user flow: every kept page loads, its links and buttons lead to the
same pages, and search and Save to my library keep working. The flow
tests run on a desktop and on a phone (Pixel 7). One test per page attaches a full-page screenshot
to the report and fails when the page scrolls sideways. A test also fails on an
uncaught error in the page, except in the tests where `allowPageErrors` is set: their page is
broken today, gets an empty API answer, or cannot load its code.
The new frontend has to keep them passing. CI runs them on every pull request
of the Odisee fork that changes `frontend/` (`.github/workflows/e2e.yml`).

`node.spec.ts` runs once, in the Playwright project `node`: the same build served under `/imls`
with `index.html` rewritten as `Dockerfile-fe` does, so links, chunks and redirects are checked
the way a node serves them.

`cms.spec.ts` runs in the project `cms`: a page of an example library on another origin
(`e2e/cms`), with a strict CSP, loads `ome.js` from the build. It plays the recordings of the
desktop tests, with the CORS header the node sends.

`quality.spec.ts` runs in the project `quality`. At 320, 768 and 1024 px, each page must have no
axe violations (WCAG 2.2 AA and the best practices) and must not scroll sideways. For the old
pages in `LEGACY_PAGES` it hides `.ome-legacy`, so only the layout around them is checked.
`REBUILT_PAGES` checks each rebuilt page in each of its states (loaded, loading, empty, error) and
the error screen. Add a rebuilt page and its states to `REBUILT_PAGES`.

`npm run lighthouse` measures the rebuilt pages in `lighthouserc.cjs` against the budget of the
proposal: LCP under 2.5 s, CLS under 0.1, and total blocking time under 200 ms in place of INP.
It needs `npm run build:prod` first, and answers the API from the desktop recordings in its
`RECORDINGS` (`E2E_RECORDING` takes several files, separated by commas). `serve.mjs` compresses
the build as the nginx of a node does. The reports go to `lighthouse/`. Add a rebuilt page to its
`url` list, and the recording of its data to `RECORDINGS`.

`dspace.spec.ts` checks OME in the real DSpace UI of the dev stack, with real data. It only runs
with `E2E_DSPACE_URL=http://localhost:4001 npx playwright test --project=dspace`.

Apart from `dspace.spec.ts`, the tests do not need a node. Each test plays back the API answers in `har/<project>/`, recorded
from a local node with the cards of `seed_cards.py`. Requests to other sites are blocked. Tests
with `playRecordedApi: false` (Old links, Error screen, Layout, Styles of the old pages, the
error tests of `cms.spec.ts` and `node.spec.ts`) answer the API themselves and need no recording.
`quality.spec.ts` and `npm run lighthouse` play the desktop recordings of "Explore lists every
channel of the node", "Home shows the newest resources and the channels" and "Search shows the
results for the query of the URL", so record them again when their answers change.

Layout checks the skip link, the page titles and where focus goes. Styles of the old pages checks
that their CSS stays inside `.ome-legacy` and never reaches the page around the app. The old pages
count as loaded once `.ome-legacy` is visible: the tabs of the layout show before them.

## Run

```sh
cd frontend
npm run build:prod             # the tests serve the production build in build/
npx playwright install chromium
npm run e2e
npx playwright show-report     # screenshots and traces
```

`serve.mjs` serves `build/` the way the production build expects it: assets under `/static/`
(Vite `base`), and `index.html` for every other path, so React Router picks the page. With
`E2E_NODE_BASE=/imls`, as `playwright.config.ts` starts it for the `node` project, it serves the
build under `/imls/` like nginx on a node: `index.html` rewritten with `data-base-path`, a 404
outside `/imls` and for a missing file under `/imls/assets/`.

## Record the API answers again

Record when a test needs an answer the recordings do not have, or when the API changes.

1. Start a node without cards and post them, from the repository root. The tests expect the ids
   1 and 2 in each seeded channel, so start from fresh volumes. Starting the news server also
   pulls cards from the dev node: check that `/api/imls/v2/collections/browse/` (the `curl` below) lists no cards
   before you post them.

   `docker compose down -v` also removes the volumes of your dev node: its INN articles and its
   node database are gone.

   ```sh
   docker compose down -v
   docker compose up -d nntp-server ome-db fastapi-server
   curl -s http://localhost:5001/api/imls/v2/collections/browse/
   API=$(docker compose ps -q fastapi-server)
   docker cp frontend/e2e/seed_cards.py $API:/app/seed_cards.py
   docker exec -e NNTP_SERVER=nntp-server -w /app $API uv run python seed_cards.py
   ```

2. Remove the recordings, then run the tests against the node. All of them:

   ```sh
   cd frontend
   rm -r e2e/har
   E2E_API_URL=http://localhost:5001 npm run e2e
   ```

   Or one test, by its title:

   ```sh
   rm e2e/har/*/explore-lists-every-channel-of-the-node.har
   E2E_API_URL=http://localhost:5001 npm run e2e -- -g "lists every channel of the node"
   ```

   With `E2E_API_URL` set, `serve.mjs` passes `/api/` on to the node and Playwright writes every
   answer to the test's HAR file.

   A test fails when the node answers with a server error. Its HAR file is still written, so
   record that test again.

3. Check the new HAR files before committing. No entry may have `"status": -1`: that request
   got no answer and would hang on playback.

4. Play the new recordings back once, without `E2E_API_URL`, and check that every test passes.
   A recording that misses a request only fails here:

   ```sh
   npm run e2e
   ```

Saving needs a CMS behind the node, so the Save test answers the save route itself with the
example `SaveResponse` of the API.
