# Contract: OMEPlugin interface addition and OERCommonsPlugin behavior

This project has no external HTTP/CLI surface for this feature; the "interface" this issue
asks about is the Python `OMEPlugin` base class every plugin subclasses. This document is the
contract other plugins (and tests) can rely on.

## `OMEPlugin.license_to_spdx(raw: str) -> str` (NEW, concrete, additive)

```python
def license_to_spdx(self, raw: str) -> str:
    """Normalize a Creative Commons license identifier to an SPDX expression.

    Accepts the license name/abbreviation/slug/URL shapes already used by existing
    plugins (e.g. "CC BY-NC-SA", "CC BY-NC-SA 4.0", "cc-by-nc-sa",
    "https://creativecommons.org/licenses/by-nc-sa/4.0/"). Unrecognized input is
    returned unchanged — this method never raises.
    """
```

**Contract guarantees**:

- Pre-existing behavior of `OMEPlugin` and every current subclass is unchanged: this is a new
  method with a complete, concrete default body. No existing method signature, attribute, or
  private license table in `oapen_books`, `open_education_network`, `pressbooks`,
  `libretexts`, or `dspace` is touched.
- Deterministic and side-effect-free: same input always produces the same output; no network
  or disk access.
- Never raises for any `str` input, including empty string (returns it unchanged).
- Case/whitespace-insensitive for at least the shapes already observed in this codebase's
  existing plugins (abbreviation, versioned name, slug, URL).

## `OERCommonsPlugin.make_metadata_card_from_json(json_payload: str) -> EducationResource` (CHANGED behavior, same signature)

**Contract guarantees** (signature unchanged from today; only the populated fields change):

- `source_url` is `f"https://oercommons.org/courses/{slug}"` when the parsed record's
  `_source.slug` is a non-empty string; otherwise `""`.
- `spdx_license_expression` is `self.license_to_spdx(_source.license)` when `_source.license`
  is a non-empty string; otherwise `""`.
- `version_url` remains `""` always (no regression, no new fabrication).
- All other fields keep their current, already-correct mapping.
- Still raises the same `pydantic.ValidationError` it does today for a payload that doesn't
  match `Model`.

## Bulk-import-to-NNTP entry point (NEW script, `server/plugins/oercommons/load_oercommons_records_to_nntp.py`)

Modeled on `eric/load_eric_open_records_to_nntp.py`'s `__main__` contract, but translating
each record through the plugin instead of posting it raw:

- **Precondition**: a reachable NNTP server at `localhost:119` with the `ome.oercommons`
  newsgroup available (same precondition as the `eric` script).
- **Behavior**: for each raw record in the cached/fetched OERCommons batch, call
  `OERCommonsPlugin.make_metadata_card_from_json()` (indirectly, via
  `make_plugin_article()`), build the NNTP article, and post it to `ome.oercommons`.
- **Error handling**: a record that fails translation/validation is skipped and logged; the
  run continues with the remaining records (matches FR-008). A genuinely unreachable NNTP
  server raises `ConnectionRefusedError` with a clear message (matches the `eric` script's
  existing behavior) rather than a bare traceback.
- **Output**: one posted NNTP article per successfully-translated record; a final count of
  records posted, printed the same way the `eric` script reports its count today.
