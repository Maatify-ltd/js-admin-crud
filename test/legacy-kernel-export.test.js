/**
 * Spreadsheet formula injection in the legacy table exports (OWASP CSV Injection).
 *
 * `legacy/kernel/data_table.js` ships verbatim into the Athar admin panel. Its
 * CSV export quoted text cells and doubled their quotes, but CSV quoting does
 * not stop a spreadsheet from evaluating `"=1+1"` as a formula, and the Excel
 * export (an HTML table saved as .xls) wrote cells as-is. Both now run through
 * `tableNeutralizeFormula`, which mirrors `neutralizeFormula` in
 * `src/table/export.js`.
 *
 * Every test drives the real `#export-csv` / `#export-excel` buttons of a
 * rendered table and reads the file content that would be downloaded.
 */

import { describe, it, expect } from 'vitest';
import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neutralizeFormula } from '../src/index.js';

const KERNEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../legacy/kernel');

/** Text that a spreadsheet would evaluate, each paired with its neutralized form. */
const FORMULAS = [
  '=1+1',
  '+SUM(A1:A2)',
  '-2+3',
  '@SUM(A1)',
  '=HYPERLINK("https://example.test","x")',
  "=cmd|'/c calc'!A1",
  '\tfoo',
  '\rfoo',
];

/** Leading blanks that spreadsheet applications may trim before deciding. */
const LEADING_BLANK_FORMULAS = [' =1+1', '   +1', '\n=1+1', '\r\n@x', '\t=1+1', ' =1+1'];

/** Text that is data and must come out unchanged. */
const PLAIN_TEXT = [
  'hello',
  'مرحبا بك',
  'a=b',
  'e-mail',
  'user@example.test',
  ' leading space',
  '',
];

/** Strings that are only a decimal literal: numbers, not formulas. */
const NUMERIC_STRINGS = ['42', '-5', '+20', '-12.50', '0.5', '.5', '007', '1e5', '-1.5E-3'];

/**
 * Minimal RFC 4180 reader: returns rows of `{ value, quoted }` so a test can
 * check both the decoded text and whether the field was written bare.
 */
function readCsv(text) {
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        value += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        value += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
      quoted = true;
    } else if (ch === ',' || ch === '\n') {
      row.push({ value, quoted });
      value = '';
      quoted = false;
      if (ch === '\n') {
        rows.push(row);
        row = [];
      }
    } else {
      value += ch;
    }
  }
  row.push({ value, quoted });
  rows.push(row);
  return rows;
}

/**
 * Render `rows` with the legacy table and capture what its export buttons would
 * download. `Blob`, `URL.createObjectURL` and the anchor click are stubbed: jsdom
 * implements none of the download path.
 */
function renderTable(rows, { columns = ['Value'], keys = ['value'] } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="table-container"></div></body></html>', {
    runScripts: 'outside-only',
    url: 'https://admin.test/',
    virtualConsole: new VirtualConsole(),
  });
  const { window } = dom;
  const noop = () => {};
  window.console = { log: noop, info: noop, debug: noop, error: noop, warn: noop, group: noop, groupEnd: noop, table: noop };

  const downloads = [];
  window.Blob = class {
    constructor(parts, options = {}) {
      this.content = parts.join('');
      this.type = options.type;
    }
  };
  window.URL.createObjectURL = (blob) => {
    downloads.push({ content: blob.content, type: blob.type, filename: null });
    return 'blob:https://admin.test/export';
  };
  window.URL.revokeObjectURL = noop;
  window.HTMLAnchorElement.prototype.click = function click() {
    downloads.at(-1).filename = this.download;
  };

  window.eval(fs.readFileSync(path.join(KERNEL, 'data_table.js'), 'utf8'));
  window.TableComponent(rows, columns, keys, { page: 1, total: rows.length });

  const press = (selector) => {
    window.document.querySelector(`#table-container ${selector}`).click();
    return downloads.at(-1);
  };
  return {
    window,
    csv: () => press('#export-csv'),
    excel: () => press('#export-excel'),
  };
}

/** One column, one row per value; returns the decoded data cells of the CSV. */
function csvCells(values) {
  const file = renderTable(values.map((value) => ({ value }))).csv();
  return readCsv(file.content).slice(1).map((row) => row[0]);
}

/** One column, one row per value; returns the text of every Excel data cell. */
function excelCells(values) {
  const table = renderTable(values.map((value) => ({ value })));
  const template = table.window.document.createElement('template');
  template.innerHTML = table.excel().content;
  return [...template.content.querySelectorAll('td')].map((td) => td.textContent);
}

describe('legacy data_table.js — CSV export', () => {
  it('prefixes text a spreadsheet would evaluate as a formula', () => {
    expect(csvCells(FORMULAS).map((c) => c.value)).toEqual(FORMULAS.map((s) => `'${s}`));
  });

  it('looks past leading blanks before deciding', () => {
    expect(csvCells(LEADING_BLANK_FORMULAS).map((c) => c.value)).toEqual(
      LEADING_BLANK_FORMULAS.map((s) => `'${s}`),
    );
  });

  it('leaves ordinary text unchanged', () => {
    expect(csvCells(PLAIN_TEXT).map((c) => c.value)).toEqual(PLAIN_TEXT);
  });

  it('keeps commas, quotes and line breaks inside one field', () => {
    const values = ['a,b', 'say "hi"', 'line 1\nline 2', '"=1+1"', 'x,=1+1'];
    const cells = csvCells(values);
    expect(cells.map((c) => c.value)).toEqual(['a,b', 'say "hi"', 'line 1\nline 2', '"=1+1"', 'x,=1+1']);
    expect(cells.every((c) => c.quoted)).toBe(true);
  });

  it('writes number values bare and unchanged, negatives included', () => {
    const cells = csvCells([42, -5, 0, 3.75, -0.5]);
    expect(cells.map((c) => c.value)).toEqual(['42', '-5', '0', '3.75', '-0.5']);
    expect(cells.some((c) => c.quoted)).toBe(false);
  });

  it('keeps numeric strings as numbers, without the formula prefix', () => {
    expect(csvCells(NUMERIC_STRINGS).map((c) => c.value)).toEqual(NUMERIC_STRINGS);
  });

  it('writes null and undefined as empty fields', () => {
    expect(csvCells([null, undefined]).map((c) => c.value)).toEqual(['', '']);
  });

  it('quotes and guards values that are neither text nor numbers', () => {
    const cells = csvCells([true, ['=1+1', 'b'], { toString: () => '@x' }]);
    expect(cells.map((c) => c.value)).toEqual(['true', "'=1+1,b", "'@x"]);
    expect(cells.every((c) => c.quoted)).toBe(true);
  });

  it('keeps every row and column in place, header included', () => {
    const file = renderTable(
      [
        { name: '=1+1', note: 'a,b', total: -5 },
        { name: 'Ali', note: 'line 1\nline 2', total: '12.50' },
      ],
      { columns: ['Name', 'Note, details', 'Total'], keys: ['name', 'note', 'total'] },
    ).csv();
    expect(file.filename).toBe('table.csv');
    expect(file.type).toBe('text/csv');
    expect(readCsv(file.content).map((row) => row.map((c) => c.value))).toEqual([
      ['Name', 'Note, details', 'Total'],
      ["'=1+1", 'a,b', '-5'],
      ['Ali', 'line 1\nline 2', '12.50'],
    ]);
  });

  it('guards a header the same way as a data cell', () => {
    const file = renderTable([{ value: 'x' }], { columns: ['=1+1'] }).csv();
    expect(readCsv(file.content)[0][0].value).toBe("'=1+1");
  });
});

describe('legacy data_table.js — Excel export', () => {
  it('prefixes formulas, leading blanks included', () => {
    const values = [...FORMULAS, ...LEADING_BLANK_FORMULAS];
    // HTML parsing turns CR and CRLF into LF, for any reader of the .xls file.
    expect(excelCells(values)).toEqual(values.map((s) => `'${s}`.replace(/\r\n?/g, '\n')));
  });

  it('leaves text, numbers and numeric strings unchanged', () => {
    const values = [...PLAIN_TEXT, 42, -5, 0, 3.75, ...NUMERIC_STRINGS];
    expect(excelCells(values)).toEqual(values.map(String));
  });

  it('still escapes markup after neutralizing', () => {
    const table = renderTable([{ value: '=<img src=x onerror=alert(1)>' }]);
    const file = table.excel();
    expect(file.filename).toBe('table.xls');
    const template = table.window.document.createElement('template');
    template.innerHTML = file.content;
    expect(template.content.querySelector('img')).toBeNull();
    expect(template.content.querySelector('td').textContent).toBe("'=<img src=x onerror=alert(1)>");
  });
});

describe('one rule for both trees', () => {
  it('tableNeutralizeFormula and neutralizeFormula agree on every input', () => {
    const { window } = renderTable([]);
    const inputs = [...FORMULAS, ...LEADING_BLANK_FORMULAS, ...PLAIN_TEXT, ...NUMERIC_STRINGS, '-', '+', '@', '='];
    for (const input of inputs) {
      expect(window.tableNeutralizeFormula(input), JSON.stringify(input)).toBe(neutralizeFormula(input));
    }
  });
});
