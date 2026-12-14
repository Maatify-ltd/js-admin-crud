import { describe, it, expect } from 'vitest';
import { toCsv, toHtmlTable, neutralizeFormula } from '../src/index.js';

describe('export', () => {
  it('neutralizes spreadsheet formulas', () => {
    for (const s of ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\tx']) expect(neutralizeFormula(s)).toBe(`'${s}`);
    expect(neutralizeFormula('hello')).toBe('hello');
  });
  it('looks past leading blanks before deciding (js-admin-crud#1)', () => {
    for (const s of [' =1+1', '   +1', '\n=1+1', '\r\n@x', '\t=1+1', ' =1+1']) expect(neutralizeFormula(s)).toBe(`'${s}`);
    for (const s of ['\tfoo', '\rfoo']) expect(neutralizeFormula(s)).toBe(`'${s}`);
    for (const s of [' leading space', 'a=b', 'e-mail', 'user@example.test']) expect(neutralizeFormula(s)).toBe(s);
  });
  it('leaves numbers and numeric strings unchanged', () => {
    for (const v of [-5, 3.75, '-5', '+20', '-12.50', '.5', '1e5', '-1.5E-3']) expect(neutralizeFormula(v)).toBe(String(v));
    for (const s of ['-2+3', '-5 ', ' -5', '-1e', '--5']) expect(neutralizeFormula(s)).toBe(`'${s}`);
  });
  it('html export keeps negative numbers and guards formulas after a blank', () => {
    const out = toHtmlTable(['N', 'V'], ['n', 'v'], [{ n: -5, v: ' =1+1' }]);
    expect(out).toContain('<td>-5</td>');
    expect(out).toContain("<td>&#39; =1+1</td>");
  });
  it('csv quotes, doubles quotes and guards formulas; keeps numbers', () => {
    const csv = toCsv(['Name', 'N'], ['name', 'n'], [{ name: '=HYPERLINK("x")', n: -5 }, { name: 'a"b', n: null }]);
    expect(csv).toBe('"Name","N"\n"\'=HYPERLINK(""x"")",-5\n"a""b",');
  });
  it('html export escapes cells and headers', () => {
    const out = toHtmlTable(['<h>'], ['v'], [{ v: '<script>x</script>' }]);
    expect(out).not.toContain('<script>');
    expect(out).toContain('&lt;script&gt;');
    expect(out).toContain('&lt;h&gt;');
  });
});
