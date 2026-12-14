/**
 * The legacy kernel's global `showAlert`: one owner, one contract.
 *
 * `callback_handler.js` and `data_table.js` both used to declare a global
 * `function showAlert`. A page that loads both (the Athar admin templates load
 * callback_handler.js first) ended up with data_table.js's narrower copy: two
 * arguments, a fixed 5000 ms, no `showAlert(message)` form — and on a page that
 * loads only callback_handler.js, `showAlert('danger', msg)` showed the word
 * "danger" as a success and dropped the message.
 *
 * callback_handler.js now owns the function. data_table.js carries the same
 * body as `tableShowAlert` and installs it only when no `showAlert` exists. Each
 * case below runs against every way a page can load the two files, so the
 * contract cannot depend on which of them the page happened to include.
 */

import { describe, it, expect } from 'vitest';
import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KERNEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../legacy/kernel');
const read = (file) => fs.readFileSync(path.join(KERNEL, file), 'utf8');

const SCRIPT_PAYLOAD = '<img src=x onerror=alert(1)>';

const COLOR = {
  success: 'bg-green-100',
  warning: 'bg-yellow-100',
  danger: 'bg-red-100',
  info: 'bg-blue-100',
};

/**
 * Load kernel scripts into a fresh window, in order, with setTimeout recorded
 * rather than run so a test can read each alert's duration and fire it.
 */
function boot(files, { before = '' } = {}) {
  const dom = new JSDOM('<!doctype html><html><body><div id="table-container"></div></body></html>', {
    runScripts: 'outside-only',
    url: 'https://admin.test/',
    virtualConsole: new VirtualConsole(),
  });
  const { window } = dom;
  const noop = () => {};
  window.console = { log: noop, info: noop, debug: noop, warn: noop, error: noop, group: noop, groupEnd: noop, table: noop };
  const timers = [];
  window.setTimeout = (fn, ms) => {
    timers.push({ fn, ms });
    return timers.length;
  };
  if (before) window.eval(before);
  for (const file of files) window.eval(read(file));
  return { window, timers };
}

/** The alert a call produced, with what a user would see and how long for. */
function shown(env, ...args) {
  const { window, timers } = env;
  const before = timers.length;
  window.showAlert(...args);
  const el = window.document.body.lastElementChild;
  expect(el.getAttribute('role'), 'a new alert is the last thing in <body>').toMatch(/^(alert|status)$/);
  expect(timers.length).toBe(before + 1);
  const kind = Object.keys(COLOR).find((k) => el.classList.contains(COLOR[k])) || null;
  return {
    el,
    kind,
    text: el.querySelector('span').textContent,
    ms: timers[timers.length - 1].ms,
    fire: () => timers[timers.length - 1].fn(),
  };
}

/** The source text of a top-level `function name(...) { ... }` in a kernel file. */
function declaration(file, name) {
  const source = read(file);
  const start = source.search(new RegExp(`^function ${name}\\(`, 'm'));
  expect(start, `${file} declares function ${name}`).toBeGreaterThan(-1);
  return source.slice(start, source.indexOf('\n}\n', start) + 2);
}

/**
 * Every way an Athar template loads the two files, plus the reverse order,
 * which no template uses but in which the owner must still win.
 */
const LOADS = [
  ['callback_handler.js', 'data_table.js'],
  ['callback_handler.js'],
  ['data_table.js'],
  ['data_table.js', 'callback_handler.js'],
];

// ---------------------------------------------------------------------------
// Ownership
// ---------------------------------------------------------------------------

describe('who defines the global showAlert', () => {
  it('callback_handler.js then data_table.js: the owner stays in place', () => {
    const { window } = boot(['callback_handler.js', 'data_table.js']);
    expect(window.showAlert.toString()).toBe(declaration('callback_handler.js', 'showAlert'));
  });

  it('data_table.js then callback_handler.js: the owner still wins', () => {
    const { window } = boot(['data_table.js', 'callback_handler.js']);
    expect(window.showAlert.toString()).toBe(declaration('callback_handler.js', 'showAlert'));
  });

  it('data_table.js alone installs its fallback copy', () => {
    const { window } = boot(['data_table.js']);
    expect(window.showAlert).toBe(window.tableShowAlert);
  });

  it('data_table.js leaves a showAlert the page already defined', () => {
    const { window } = boot(['data_table.js'], { before: 'window.showAlert = function pageAlert() {};' });
    expect(window.showAlert.name).toBe('pageAlert');
  });

  it('only callback_handler.js declares a top-level function showAlert', () => {
    const declares = (file) => /^function\s+showAlert\s*\(/m.test(read(file));
    expect(declares('callback_handler.js')).toBe(true);
    expect(declares('data_table.js')).toBe(false);
  });

  it('the fallback is the owner under another name, byte for byte', () => {
    const owner = declaration('callback_handler.js', 'showAlert');
    const fallback = declaration('data_table.js', 'tableShowAlert');
    expect(fallback.replace(/^function tableShowAlert\(/, 'function showAlert(')).toBe(owner);
  });
});

// ---------------------------------------------------------------------------
// The contract, under every load
// ---------------------------------------------------------------------------

describe.each(LOADS.map((files) => [files.join(' + '), files]))('contract with %s', (_label, files) => {
  const env = () => boot(files);

  it('showAlert(message) shows the message as a success for 5000 ms', () => {
    const a = shown(env(), 'ข้อความ');
    expect([a.kind, a.text, a.ms]).toEqual(['success', 'ข้อความ', 5000]);
  });

  it('showAlert(message, duration) shows the message as a success for that long', () => {
    const a = shown(env(), 'Saved', 3000);
    expect([a.kind, a.text, a.ms]).toEqual(['success', 'Saved', 3000]);
  });

  // The six rules of the docblock, each pinned by a call that tells two forms apart.
  it.each([
    ['1: one argument is the message, even a type name', ['danger'], 'success', 'danger', 5000],
    ['1: no argument at all', [], 'success', '', 5000],
    ['2: three arguments are always (type, message, duration)', ['notice', 42, 3000], 'info', '42', 3000],
    ['2: three arguments with a null message', ['notice', null, 3000], 'info', '', 3000],
    ['2: three arguments with an undefined message', ['Saved', undefined, 3000], 'info', '', 3000],
    ['3: a type, then an undefined message', ['d', undefined], 'danger', '', 5000],
    ['4: a number second is the duration, even NaN', ['Saved', Number.NaN], 'success', 'Saved', 5000],
    ['5: a null second counts as omitted', ['Saved', null], 'success', 'Saved', 5000],
    ['5: an undefined second counts as omitted', ['Saved', undefined], 'success', 'Saved', 5000],
    ['6: a string second is the message, never a duration', ['Saved', '3000'], 'info', '3000', 5000],
    ['6: an unknown type keeps its message', ['notice', 'kept'], 'info', 'kept', 5000],
  ])('rule %s', (_label, args, kind, text, ms) => {
    const a = shown(env(), ...args);
    expect([a.kind, a.text, a.ms]).toEqual([kind, text, ms]);
  });

  it.each([
    ['s', 'success'],
    ['success', 'success'],
    ['w', 'warning'],
    ['warning', 'warning'],
    ['d', 'danger'],
    ['danger', 'danger'],
    ['error', 'danger'],
    ['i', 'info'],
    ['info', 'info'],
  ])('type %s renders as %s', (type, kind) => {
    const a = shown(env(), type, 'msg');
    expect([a.kind, a.text, a.ms]).toEqual([kind, 'msg', 5000]);
    expect(a.el.getAttribute('role')).toBe(kind === 'danger' ? 'alert' : 'status');
  });

  it('honours a duration for every type form', () => {
    const e = env();
    expect(shown(e, 'd', 'x', 15000).ms).toBe(15000);
    expect(shown(e, 'success', 'x', 1200).ms).toBe(1200);
  });

  it.each([[0], [-1], [Number.NaN], [Number.POSITIVE_INFINITY], ['3000'], [null]])(
    'falls back to 5000 ms for duration %s',
    (duration) => {
      expect(shown(env(), 'w', 'x', duration).ms).toBe(5000);
    },
  );

  it.each([['notice'], [undefined], [null], ['S'], ['toString'], ['__proto__'], ['constructor']])(
    'keeps the message of an unknown type %s and shows it as info',
    (type) => {
      const a = shown(env(), type, 'kept');
      expect([a.kind, a.text]).toEqual(['info', 'kept']);
    },
  );

  it('shows null and undefined messages as an empty alert', () => {
    const e = env();
    expect(shown(e, 'd', null).text).toBe('');
    expect(shown(e, 'd', undefined).text).toBe('');
    expect(shown(e, null).text).toBe('');
  });

  it('shows other values through String()', () => {
    const e = env();
    expect(shown(e, 's', 0).text).toBe('0');
    expect(shown(e, 's', 42).text).toBe('42');
  });

  it('renders the message as raw text, never as markup', () => {
    const e = env();
    for (const message of [SCRIPT_PAYLOAD, '&amp; <b>bold</b>']) {
      const a = shown(e, 'd', message);
      expect(a.text).toBe(message);
      expect(a.el.querySelector('img, b, script')).toBeNull();
    }
  });

  it('returns the alert element it appended', () => {
    const e = env();
    const el = e.window.showAlert('s', 'x');
    expect(el).toBe(e.window.document.body.lastElementChild);
  });

  it('removes the alert when its timer fires', () => {
    const e = env();
    const a = shown(e, 's', 'bye');
    a.fire();
    expect(e.window.document.body.contains(a.el)).toBe(false);
  });

  it('closes on the button, which has no inline handler', () => {
    const e = env();
    const a = shown(e, 'i', 'x');
    const close = a.el.querySelector('button');
    expect(close.hasAttribute('onclick')).toBe(false);
    expect(close.getAttribute('aria-label')).toBe('Close');
    close.click();
    expect(e.window.document.body.contains(a.el)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// The kernel's own failure paths reach the same alert
// ---------------------------------------------------------------------------

describe('kernel failure paths', () => {
  it.each(LOADS.filter((f) => f.includes('data_table.js')).map((f) => [f.join(' + '), f]))(
    'data_table.js configuration and load errors with %s',
    async (_label, files) => {
      const e = boot(files);
      e.window.fetch = async () => ({ ok: false, status: 500 });

      await e.window.createTable('items', {}, [], []);
      let alert = e.window.document.body.lastElementChild;
      expect(alert.querySelector('span').textContent).toBe('Table configuration error');
      expect(alert.classList.contains(COLOR.danger)).toBe(true);

      await e.window.createTable('items', {}, ['Name'], ['name']);
      alert = e.window.document.body.lastElementChild;
      expect(alert.querySelector('span').textContent).toBe('HTTP 500');
      expect(alert.classList.contains(COLOR.danger)).toBe(true);
    },
  );

  it('data_table.js routes its alerts through the page showAlert', async () => {
    const e = boot(['callback_handler.js', 'data_table.js']);
    const calls = [];
    e.window.showAlert = (...args) => calls.push(args);
    await e.window.createTable('items', {}, [], []);
    expect(calls).toEqual([['danger', 'Table configuration error']]);
  });

  it.each(LOADS.filter((f) => f.includes('callback_handler.js')).map((f) => [f.join(' + '), f]))(
    'callback_handler.js reports an unknown response as a danger alert with %s',
    async (_label, files) => {
      const e = boot(files);
      e.window.fetch = async () => ({ json: async () => ({ unexpected: true }) });
      e.window.setInterval = () => 0; // the progress bar ticks 100 times otherwise
      await e.window.createCallbackHandler('/api').callback('anything');
      const alert = e.window.document.body.lastElementChild;
      expect(alert.querySelector('span').textContent).toBe('Unexpected server response');
      expect(alert.classList.contains(COLOR.danger)).toBe(true);
    },
  );
});
