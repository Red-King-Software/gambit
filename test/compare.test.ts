import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {COMPARE_MARGINS, compareReports, pieceMargin, readReport} from '../src/compare.js';
import {renderCompareTerminal} from '../src/report/compare-terminal.js';
import type {Piece, Report} from '../src/types.js';
import {report} from './fixtures/report.js';

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');
const clone = (r: Report): Report => structuredClone(r);
const pieceOf = (r: Report, id: string) => r.pieces.find(p => p.id === id)!;

/** The same store an hour later, with Rebuy removed and a new app added. */
function after(): Report {
  const r = clone(report('en'));
  r.fetchTime = '2026-12-04T19:00:00.000Z';
  const rebuy = pieceOf(r, 'app:rebuy-personalization-engine');
  Object.assign(rebuy, {mainThreadMs: 0, transferBytes: 0, requests: 0, urls: []});
  const added: Piece = {...structuredClone(pieceOf(r, 'app:klaviyo-email-marketing-sms')), id: 'app:new-upsell', name: 'New Upsell', mainThreadMs: 200, transferBytes: 50_000, requests: 2};
  r.pieces.push(added);
  r.totals = {...r.totals, mainThreadMs: r.totals.mainThreadMs - 1100 + 200};
  r.metrics = {...r.metrics, performanceScore: 55, lcp: 3000};
  return r;
}

describe('compareReports', () => {
  it('sees no change between a report and itself', () => {
    const c = compareReports(report('en'), report('en'));
    expect(c.warnings).toEqual([]);
    expect(c.pieces.every(p => p.status === 'kept' && p.mainThreadMs === 0 && p.withinNoise)).toBe(true);
    for (const n of Object.values(c.page)) expect(n).toMatchObject({change: 0, withinNoise: true});
  });

  it('lists apps that stopped loading and new ones, then the biggest changes', () => {
    const c = compareReports(report('en'), after());
    const gone = c.pieces.filter(p => p.status === 'gone');
    expect(gone.map(p => p.id)).toEqual(['app:rebuy-personalization-engine']);
    expect(gone[0]).toMatchObject({mainThreadMs: -1100, before: {mainThreadMs: 1100}, after: undefined, marginMs: null, withinNoise: false});
    const added = c.pieces.filter(p => p.status === 'new');
    expect(added.map(p => p.id)).toEqual(['app:new-upsell']);
    expect(added[0]).toMatchObject({mainThreadMs: 200, before: undefined, after: {mainThreadMs: 200}});
    expect(c.pieces.map(p => p.status)).toEqual([...c.pieces.map(p => p.status)].sort((a, b) => ['gone', 'new', 'kept'].indexOf(a) - ['gone', 'new', 'kept'].indexOf(b)));
  });

  it('only lists apps and tags that loaded something in one of the reports', () => {
    const idle = (r: Report) => {
      r.pieces.push({...structuredClone(pieceOf(r, 'app:klaviyo-email-marketing-sms')), id: 'app:idle', name: 'Idle', mainThreadMs: 0, transferBytes: 0, requests: 0, urls: []});
      return r;
    };
    const c = compareReports(idle(report('en')), idle(after()));
    expect(c.pieces.every(p => p.kind === 'app' || p.kind === 'tag')).toBe(true);
    // An app block that loaded nothing in either report is left out.
    expect(c.pieces.find(p => p.id === 'app:idle')).toBeUndefined();
    expect(c.pieces.find(p => p.id === 'app:klaviyo-email-marketing-sms')).toBeDefined();
  });

  it('treats changes up to the measured margin as noise', () => {
    const before = report('en');
    const r = clone(before);
    // Score: 10 points is noise, 11 is not.
    r.metrics.performanceScore = before.metrics.performanceScore! + COMPARE_MARGINS.score.points;
    expect(compareReports(before, r).page.score).toMatchObject({change: 10, margin: 10, withinNoise: true});
    r.metrics.performanceScore += 1;
    expect(compareReports(before, r).page.score.withinNoise).toBe(false);
    // Main content: half the time before is noise.
    r.metrics.lcp = before.metrics.lcp! * 1.5;
    expect(compareReports(before, r).page.lcp).toMatchObject({margin: before.metrics.lcp! * 0.5, withinNoise: true});
    r.metrics.lcp = before.metrics.lcp! * 1.6;
    expect(compareReports(before, r).page.lcp.withinNoise).toBe(false);
    // A missing number has no change.
    r.metrics.tbt = null;
    expect(compareReports(before, r).page.tbt).toMatchObject({change: null, withinNoise: false});
  });

  it('gives each app a margin of 50 ms or 30% of its time, whichever is larger', () => {
    expect(pieceMargin(0)).toBe(50);
    expect(pieceMargin(100)).toBe(50);
    expect(pieceMargin(1000)).toBe(300);
    const before = report('en');
    const r = clone(before);
    const gtm = () => compareReports(before, r).pieces.find(p => p.id === pieceOf(before, 'tag:google tag manager').id)!;
    pieceOf(r, 'tag:google tag manager').mainThreadMs = 1200 + 360;
    expect(gtm()).toMatchObject({status: 'kept', mainThreadMs: 360, marginMs: 360, withinNoise: true});
    pieceOf(r, 'tag:google tag manager').mainThreadMs = 1200 + 400;
    expect(gtm().withinNoise).toBe(false);
  });

  it('warns when the two reports cannot be compared like with like', () => {
    const before = report('en');
    const r = clone(before);
    r.finalUrl = 'https://www.example-store.com/products/mug';
    r.formFactor = 'desktop';
    r.tool = {...r.tool, lighthouseVersion: '12.0.0'};
    r.fetchTime = '2026-12-01T10:00:00.000Z';
    expect(compareReports(before, r).warnings).toEqual(['different-page', 'different-profile', 'different-lighthouse', 'before-is-newer']);
    // www and a trailing slash do not make a different page.
    const same = clone(before);
    same.finalUrl = 'https://example-store.com';
    expect(compareReports(before, same).warnings).toEqual([]);
  });
});

describe('compare in the terminal', () => {
  for (const lang of ['en', 'es'] as const) {
    it(`fits in 80 columns (${lang})`, () => {
      const r = after();
      r.lang = lang;
      for (const color of [true, false]) {
        const out = stripAnsi(renderCompareTerminal(compareReports(report(lang), r), {color, lang}));
        for (const line of out.split('\n')) expect([...line].length, line).toBeLessThanOrEqual(80);
      }
    });
  }

  it('shows removed and new apps and marks noise', () => {
    const out = renderCompareTerminal(compareReports(report('en'), after()), {color: false, lang: 'en'});
    expect(out).toContain('No longer loading (1)');
    expect(out).toContain('Rebuy Personalization');
    expect(out).toContain('New (1)');
    expect(out).toContain('New Upsell');
    expect(out).toContain('+14 points');
    expect(out).toContain('(within noise)');
  });

  it('names the profile, in the language of the comparison', () => {
    expect(renderCompareTerminal(compareReports(report('es'), report('es')), {color: false, lang: 'es'})).toContain('(móvil, Lighthouse 13.7.0)');
    const desktop = clone(report('en'));
    desktop.formFactor = 'desktop';
    const out = renderCompareTerminal(compareReports(report('en'), desktop), {color: false, lang: 'en'});
    expect(out).toContain('(mobile → desktop, Lighthouse 13.7.0)');
    expect(out).toContain('One report is mobile and the other desktop');
  });

  it('says point or points, punto or puntos', () => {
    const r = clone(report('es'));
    r.totals = {...r.totals, appsPercent: r.totals.appsPercent + 1};
    r.metrics = {...r.metrics, performanceScore: r.metrics.performanceScore! - 1};
    expect(renderCompareTerminal(compareReports(report('en'), r), {color: false, lang: 'en'})).toContain('+1 point (within noise)');
    const es = renderCompareTerminal(compareReports(report('es'), r), {color: false, lang: 'es'});
    expect(es).toContain('−1 punto');
    expect(es).not.toContain('−1 puntos');
  });

  it('lists at most ten removed apps and points to the JSON for the rest', () => {
    const before = report('en');
    for (let i = 0; i < 12; i++) before.pieces.push({...structuredClone(pieceOf(before, 'app:klaviyo-email-marketing-sms')), id: `app:old-${i}`, name: `Old app ${i}`});
    const out = renderCompareTerminal(compareReports(before, report('en')), {color: false, lang: 'en'});
    expect(out).toContain('No longer loading (12)');
    expect(out).toContain('and 2 more in the JSON file');
  });
});

describe('readReport', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gambit-compare-'));
  const file = (name: string, text: string) => {
    const path = join(dir, name);
    writeFileSync(path, text);
    return path;
  };

  it('reads a saved report', () => {
    const path = file('ok.json', JSON.stringify(report('en')));
    expect(readReport(path).verdict).toBe(report('en').verdict);
  });

  it('rejects files that are not Gambit reports, saying which file', () => {
    for (const [name, text] of [
      ['broken.json', '{"tool":'],
      ['lighthouse.json', JSON.stringify({lighthouseVersion: '13.7.0', audits: {}})],
      ['old.json', JSON.stringify({...report('en'), verdict: 'checkmate'})],
    ] as const) {
      const path = file(name, text);
      expect(() => readReport(path)).toThrow(`${path} is not a Gambit JSON report`);
    }
    const path = file('es.json', '[]');
    expect(() => readReport(path, 'es')).toThrow('no es un informe JSON de Gambit');
  });
});
