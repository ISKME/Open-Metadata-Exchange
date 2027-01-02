# Quickstart: Validate the completed OERCommons import

## Prerequisites

- `uv sync --group dev` (standard project setup, per `CONTRIBUTING.md`)
- A local INN/NNTP server reachable at `localhost:119` with `ome.oercommons` creatable
  (provided by this repo's Docker Compose stack; see the isolated test-stack instructions used
  for this PR, not the contributor's already-running main stack)

## 1. Prove the mapping fix (no services needed)

```bash
uv run python -c "
from server.plugins.oercommons.plugin import OERCommonsPlugin
from pathlib import Path
plugin = OERCommonsPlugin()
card = plugin.make_metadata_card_from_json(
    Path('server/plugins/oercommons/oercommons_item.json').read_text()
)
print(f'{card.source_url = }')
print(f'{card.spdx_license_expression = }')
print(f'{card.version_url = }')
"
```

**Expected**: `source_url` is a real `https://oercommons.org/courses/...` URL,
`spdx_license_expression` is a non-empty SPDX id (e.g. `CC-BY-NC-SA-4.0`), `version_url` is
`""`.

## 2. Prove the shared helper doesn't disturb other plugins

```bash
uv run pytest tests/test_oapen_books* tests/test_open_education_network* tests/test_pressbooks* tests/test_libretexts* tests/test_dspace* -q
```

**Expected**: unchanged pass/fail results from before this change (no new failures).

## 3. Prove the end-to-end import (requires the NNTP server)

```bash
./server/plugins/oercommons/bulk_import.py           # fetch/cache + translate
./server/plugins/oercommons/load_oercommons_records_to_nntp.py   # translate -> NNTP article -> post
```

**Expected**: the script reports each record posted to `ome.oercommons`, and a subsequent read
of that newsgroup returns the same title/attachments that were posted (see
`eric/load_eric_open_records_to_nntp.py`'s `nntp_read()` for the read-back pattern this
borrows).

## 4. Run the full relevant test suite

```bash
uv run pytest tests/test_oercommons_bulk_import.py tests/test_nntp_article.py tests/test_ome_node.py -q
```

**Expected**: all pass; `tests/test_ome_node.py`'s `len(channels) == 18` assertions are
unaffected (no newsgroup was added).

## 5. Confirm plugin discovery and docs wiring

```bash
./server/get_ome_plugins.py
PYTHONPATH="." scripts/sync_plugin_docs.py
uv run sphinx-build -c docs . docs/_build/html
test -f docs/_build/html/server/plugins/oercommons/README.html
uvx pre-commit run --all-files
```
