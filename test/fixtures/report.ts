/**
 * A full report built from the fixture store, shared by the report tests and the accessibility check.
 */
import {analyze} from '../../src/analyze.js';
import type {Report} from '../../src/types.js';
import {HTML, MAIN_THREAD, PAGE, RECORDS} from './store.js';

export function report(lang: 'en' | 'es'): Report {
  const a = analyze({
    finalUrl: PAGE,
    documentUrl: PAGE,
    html: HTML,
    records: RECORDS,
    mainThreadByUrl: MAIN_THREAD,
    inline: [],
    lcp: {type: 'image', url: 'https://www.example-store.com/cdn/shop/files/hero.jpg?v=1&width=750', label: 'div.banner > img'},
  });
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
    themeAndMedia: a.themeAndMedia,
    warnings: [],
  };
}

/** Adds a measured --impact result to the first app. */
export function withImpact(r: Report): Report {
  const piece = r.pieces.find(p => p.kind === 'app')!;
  piece.impact = {runs: 1, mainThreadMs: 900, tbtMs: 300, lcpMs: 120, transferBytes: 200_000, scorePoints: 4, withinNoise: false, patterns: ['*x*']};
  r.impact = {runs: 1, baseline: {mainThreadMs: [10000, 10000], tbtMs: [1500, 1500], lcpMs: [4200, 4200], scorePoints: [41, 41]}};
  return r;
}
