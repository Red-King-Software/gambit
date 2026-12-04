import {describe, expect, it} from 'vitest';
import {analyze} from '../src/analyze.js';
import {strings} from '../src/i18n.js';
import {escapeHtml, renderHtml} from '../src/report/html.js';
import {renderTerminal} from '../src/report/terminal.js';
import type {Report} from '../src/types.js';
import {HTML, MAIN_THREAD, PAGE, RECORDS} from './fixtures/store.js';

function report(lang: 'en' | 'es'): Report {
  const a = analyze({finalUrl: PAGE, documentUrl: PAGE, html: HTML, records: RECORDS, mainThreadByUrl: MAIN_THREAD, inline: []});
  return {
    tool: {name: 'gambit', version: '0.0.0-test', lighthouseVersion: '13.7.0'},
    url: PAGE,
    finalUrl: PAGE,
    fetchTime: '2026-12-04T18:00:00.000Z',
    lang,
    formFactor: 'mobile',
    facts: {...a.facts, appBlocks: a.facts.appBlocks.map(b => ({handle: b.handle, block: b.block}))},
    metrics: {performanceScore: 41, fcp: 1800, lcp: 4200, tbt: 1500, cls: 0.01, speedIndex: 5000},
    totals: a.totals,
    verdict: a.verdict,
    pieces: a.pieces,
    leftovers: a.leftovers,
    warnings: [],
  };
}

describe('HTML report', () => {
  const html = renderHtml(report('en'));

  it('is a single self-contained file', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).not.toMatch(/<link[^>]+href="https?:/);
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).toContain('font/woff2;base64,');
  });

  it('draws 64 squares', () => {
    expect(html.match(/class="sq"/g)).toHaveLength(64);
  });

  it('shows the verdict, annotations and the trademark notice', () => {
    expect(html).toContain('>Checkmate<');
    expect(html).toContain('Rebuy Personalization Engine');
    expect(html).toContain('Shopify is a trademark of Shopify Inc.');
  });

  it('escapes everything that comes from the store', () => {
    const r = report('en');
    r.pieces[0]!.name = '<img src=x onerror=alert(1)>';
    const out = renderHtml(r);
    expect(out).not.toContain('<img src=x');
    expect(escapeHtml('"<&>\'')).toBe('&quot;&lt;&amp;&gt;&#39;');
  });

  it('speaks Spanish with --lang es', () => {
    const es = renderHtml(report('es'));
    expect(es).toContain('lang="es"');
    expect(es).toContain('Jaque mate');
    expect(es).toContain('Posibles restos');
  });

  it('always shows the rating word next to the chess mark', () => {
    expect(html).toMatch(/class="grade grade-blunder"><b aria-hidden="true">\?\?<\/b>Blunder</);
    expect(renderHtml(report('es'))).toMatch(/class="grade grade-blunder"><b aria-hidden="true">\?\?<\/b>Error grave</);
  });

  it('labels every number for small screens', () => {
    expect(html).toContain('data-label="Main thread"');
    expect(html).toContain('data-label="Rating"');
  });

  it('says where to start', () => {
    expect(html).toMatch(/<p class="next">Start with [^<]+: [^<]+ on its own\.<\/p>/);
  });

  it('translates the names Gambit makes up', () => {
    const es = renderHtml(report('es'));
    expect(es).toContain('Píxel personalizado 222');
    expect(es).not.toContain('Custom pixel 222');
  });

  it('lists every measured gain when --impact ran', () => {
    const r = report('en');
    const piece = r.pieces.find(p => p.kind === 'app')!;
    piece.impact = {runs: 1, mainThreadMs: 900, tbtMs: 300, lcpMs: 120, transferBytes: 200_000, scorePoints: 4, withinNoise: false, patterns: ['*x*']};
    r.impact = {runs: 1, baseline: {mainThreadMs: [10000, 10000], tbtMs: [1500, 1500], lcpMs: [4200, 4200], scorePoints: [41, 41]}};
    const out = renderHtml(r);
    expect(out).toContain('<table class="itable">');
    expect(out).toMatch(/<td>−900 ms<\/td><td>−300 ms<\/td><td>−120 ms<\/td><td>\+4<\/td>/);
  });

  it('never uses em dashes in visible text', () => {
    const EM_DASH = String.fromCharCode(0x2014);
    for (const lang of ['en', 'es'] as const) {
      expect(renderHtml(report(lang))).not.toContain(EM_DASH);
      expect(JSON.stringify(strings(lang))).not.toContain(EM_DASH);
    }
  });
});

describe('terminal report', () => {
  it('prints the verdict and the heaviest pieces without colour codes', () => {
    const out = renderTerminal(report('en'), {color: false});
    expect(out).toContain('Checkmate');
    expect(out).toContain('Google Tag Manager');
    expect(out).not.toContain('\x1b[');
  });

  it('draws the board with colours when allowed', () => {
    const out = renderTerminal(report('es'), {color: true});
    expect(out).toContain('\x1b[48;2;');
    expect(out).toContain('Jaque mate');
    // The grey squares get their own legend line.
    expect(out).toMatch(/Tema.*Página/);
  });

  it('uses terminal greys that show on light and dark backgrounds', () => {
    const out = renderTerminal(report('en'), {color: true});
    const backgrounds = [...out.matchAll(/\x1b\[48;2;(\d+);(\d+);(\d+)m/g)].map(m => m.slice(1, 4).map(Number));
    for (const [r, g, b] of backgrounds) {
      const luminance = (0.2126 * r! + 0.7152 * g! + 0.0722 * b!) / 255;
      expect(luminance).toBeLessThan(0.88);
      expect(luminance).toBeGreaterThan(0.12);
    }
  });

  const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');
  const keyLine = (out: string) => out.split('\n').find(l => /No mark|Sin marca/.test(l)) ?? '';

  it('says what the chess marks mean, with and without colour', () => {
    const plain = renderTerminal(report('en'), {color: false});
    expect(plain).toContain('?? Blunder · ? Mistake · ?! Inaccuracy · No mark: good move');
    const es = strip(renderTerminal(report('es'), {color: true}));
    expect(es).toContain('?? Error grave · ? Error · ?! Imprecisión · Sin marca: buena jugada');
    // With colour the key sits under the board, before the list of pieces.
    expect(es.indexOf('Sin marca')).toBeLessThan(es.indexOf('Apps y etiquetas más pesadas'));
    for (const out of [plain, es]) expect(keyLine(out).length).toBeLessThanOrEqual(80);
  });

  it('prints no key when no piece has a mark', () => {
    const r = report('en');
    for (const p of r.pieces) p.grade = 'good';
    expect(keyLine(renderTerminal(r, {color: false}))).toBe('');
    expect(keyLine(strip(renderTerminal(r, {color: true})))).toBe('');
  });

  it('writes the squares unit in the report language', () => {
    const es = renderTerminal(report('es'), {color: false});
    expect(es).toMatch(/\d cas\. /);
    expect(es).not.toMatch(/\d sq /);
    expect(renderTerminal(report('en'), {color: false})).toMatch(/\d sq /);
  });
});
