# `legacy/kernel/` — shipped baseline, not dead code

This directory holds the original Athar admin kernel scripts that `src/` was
extracted from. Two things about it are easy to get wrong:

1. **It is not only a historical reference.** This tree is copied verbatim into
   the Athar admin panel at `public/admin/assets/maatify/admin-kernel/js/`.
   Whatever lands here is what runs in an administrator's browser.
2. **It is not the modern implementation.** `src/` is escape-by-default
   (`escapeHtml`, `html`, `safeUrl` in `src/core/dom.js`). These files are not,
   and they are not part of the published npm package (`files` in
   `package.json` covers `dist` and `src` only).

## The escaping contract these files must keep

The stored-XSS sinks listed in [`../../docs/DESIGN.md`](../../docs/DESIGN.md)
§3.1 were closed here by the upstream port of the consumer fix
(`Maatify/athar-platform` PR #1178, issue #1184). The rules:

- `data_table.js` escapes every default-path cell through `tableEscapeHtml`
  (text, status labels, `img src`, the session `title`, the checkbox `value`,
  the load-failure message, and the Excel export). The name is prefixed because
  this file runs in the global scope and page scripts declare their own
  `escapeHtml`; a bare `const escapeHtml` here collides with a page's
  `function escapeHtml` and kills the page with a `SyntaxError`.
- Pagination numbers are coerced with `Number()` before they reach an
  attribute.
- PDF printing builds nodes with `createElement`/`textContent`. Do not
  reintroduce `document.write`.
- Alerts in `data_table.js`, `api_handler.js` and `callback_handler.js` are
  built with `createElement`/`textContent`, and close buttons are wired with
  `addEventListener`. Do not reintroduce inline `onclick`.
- Column labels are escaped both in the `<th>` text and in `data-key="…"`. The
  escaped attribute still decodes to the lower-cased label, so `dataset.key`
  and client-side sorting are unaffected.
- The CSV and Excel exports in `data_table.js` pass every data cell, and the
  CSV header, through `tableNeutralizeFormula` before quoting or escaping it.
  CSV quoting alone does not stop a spreadsheet from evaluating `"=1+1"`.
  Text whose first non-blank character is `=`, `+`, `-` or `@`, or that starts
  with a tab or carriage return, gets a leading apostrophe. Number values, and
  strings that are only a decimal literal such as `-12.50`, are left as they
  are. The rule is the one `neutralizeFormula` applies in
  `src/table/export.js`; `test/legacy-kernel-export.test.js` drives both export
  buttons and fails if the two rules drift apart.
- `select2.js` sets option labels with `textContent`.
- `admin-ui-components.js` escapes the text and attribute values of its
  builders, and validates `data-*` attribute *names* against an allow-list
  rather than escaping them. `renderSvgIcon` resolves names with
  `hasOwnProperty`, so `constructor` and `__proto__` do not reach the registry.

**Deliberately still trusted markup, by documented contract:** `customRenderers`
output in `data_table.js`, the `info` field of a `getPaginationInfo` result, and
the `icon`, `content`, `footer` and `fallbackSvg` arguments of
`admin-ui-components.js`. Each is marked in its own docblock. The shared
builders carry the escaping burden so that a page does not have to remember; a
page that concatenates raw markup on its own is outside this contract.

### `getPaginationInfo` — prefer the safe channel

The callback may return either shape:

```js
return { total, text: `${from} to ${to} of ${count}` };  // escaped, rendered as text
return { total, info: `<span>${from} to ${to}</span>` }; // TRUSTED HTML, spliced raw
```

`text` wins when both are present. `info` exists because the callbacks that
predate this contract already build spans, and silently escaping them would
strip their markup — but a callback that uses `info` owns the escaping of every
value it interpolates, including the numbers it reads out of an API response.
Reach for `text` in anything new. `total` is coerced with `Number()` either way,
because it feeds the pagination arithmetic.

## Guard

[`../../test/legacy-kernel-xss.test.js`](../../test/legacy-kernel-xss.test.js)
drives these scripts in a real DOM and asserts on the parsed result. Reverting
any of the rules above fails it: with this tree frozen at `963845e5`, 28 of its
30 assertions fail.

Run it with `npm test`. `.github/workflows/ci.yml` runs the whole suite, and
`npm audit --audit-level=high`, on every pull request and on every push to
`main`, so a change here that breaks the contract fails CI before it can be
copied. Copy this tree only from a commit whose CI run is green.

## Updating the Athar copy

There is no build step and no sync script for this tree — the copy is manual:

```
cp legacy/kernel/*.js <athar-platform>/public/admin/assets/maatify/admin-kernel/js/
```

The Athar copy additionally carries a consumer-local `options`
(`clientSideSorting`, `perPage`) parameter on `TableComponent` in
`data_table.js` that does not exist here, plus a `pages/` directory that has no
upstream equivalent. **Diff before copying**; a blind overwrite drops that
parameter. After copying, raise `ADMIN_ASSET_VERSION` per the Athar
`DEPLOYMENT.md`.
