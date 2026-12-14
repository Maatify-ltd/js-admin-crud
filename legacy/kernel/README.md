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

## The global `showAlert` — one owner

`callback_handler.js` owns the global `showAlert`. `data_table.js` carries the
same body under the name `tableShowAlert` and installs it as `window.showAlert`
only when the page has none — a page that loads the table without
`callback_handler.js`. It never replaces an existing definition.

Both files used to declare `function showAlert` at the top level. A page that
loads both (Athar loads `callback_handler.js` first) silently got
`data_table.js`'s copy: two arguments, a fixed 5000 ms, no one-argument form.
And on a page that loads only `callback_handler.js`, `showAlert('danger', msg)`
showed the word "danger" as a success and dropped the message, because that copy
knew only `s`/`w`/`d`.

The contract, whichever of the two files a page loads:

| Call | Result |
| --- | --- |
| `showAlert(message)` | success |
| `showAlert(message, duration)` | success |
| `showAlert(type, message[, duration])` | `type` below |

Which form a call is depends on how many arguments it passes, checked in
this order:

| # | Arguments passed | Form | Example |
| --- | --- | --- | --- |
| 1 | none or one | `(message)` | `showAlert('danger')` shows "danger" as a success |
| 2 | three or more | `(type, message, duration)`, whatever the values | `showAlert('notice', 42, 3000)` shows "42" as info for 3000 ms |
| 3 | two, the first a type | `(type, message)` | `showAlert('d', undefined)` is an empty danger alert |
| 4 | two, the first not a type, the second a number | `(message, duration)` | `showAlert('Saved', 3000)` |
| 5 | two, the first not a type, the second `null` or `undefined` | `(message)`: the second counts as omitted | `showAlert('Saved', undefined)` |
| 6 | any other two | `(type, message)` with an unknown type | `showAlert('Saved', '3000')` shows "3000": a string second argument is always the message, never a duration |

- **type:** `s`/`success`, `w`/`warning`, `d`/`danger`/`error`, `i`/`info`.
  Any other type, or none, shows its message as info: a message is never
  dropped. Matching is exact and case-sensitive.
- **duration:** a positive finite number of milliseconds; anything else
  (omitted, `0`, negative, `NaN`, a string) means 5000. There is no
  stay-open mode; `ApiHandler.showAlert(..., 0)` keeps its own.
- **message:** set with `textContent`, never parsed as markup. `null` and
  `undefined` show as an empty alert; anything else goes through `String()`.
- **look:** the toast `data_table.js` always drew, and the one `src/ui/alerts.js`
  draws: fixed top-left, a close button wired with `addEventListener`, one
  colour per type including dark mode, `role="alert"` for danger and
  `role="status"` otherwise. Each call appends its own toast to `<body>`.
- **returns** the alert element.

What changed for a caller, deliberately:

- `callback_handler.js` no longer writes into `#alert-container` or the legacy
  `.alert-success` / `.alert-warning` / `.alert-error` elements, and no longer
  falls back to `window.alert()`. The 15000 ms default for danger alerts
  belonged to that legacy-element path only; the `#alert-container` path, like
  the table, used 5000 ms for every type.
- `showAlert(message, duration)` now honours the duration; it was ignored.
- With an unknown first argument, the old `callback_handler.js` showed that
  argument as a success and dropped everything after it. Now rules 2 and 6
  keep the message: only rules 4 and 5 read the first argument as the message.
- `error` is an alias of `danger`, as in `src/ui/alerts.js`.

`data_table.js` raises its own alerts through `window.showAlert`, so they follow
whatever the page has. [`../../test/legacy-kernel-show-alert.test.js`](../../test/legacy-kernel-show-alert.test.js)
runs the contract under every load order and fails if `tableShowAlert` stops
being byte-identical to the owner.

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
