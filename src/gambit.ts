/**
 * Gambit's programmatic API: analyse a store and get a Report.
 */
import {createRequire} from 'node:module';
import {analyze} from './analyze.js';
import {baselineSpread, estimate, impactCandidates, summarize, type RunSummary} from './impact.js';
import {runLighthouse, type RunData, type RunOptions} from './lighthouse.js';
import type {Report} from './types.js';

const require = createRequire(import.meta.url);
export const VERSION: string = (require('../package.json') as {version: string}).version;

export interface GambitOptions extends RunOptions {
  lang?: 'en' | 'es';
  /** Measure again with each app blocked. */
  impact?: boolean;
  /** Lighthouse runs per measurement (baseline and each blocked app) when impact is on. */
  runs?: number;
  /** Only test the N heaviest pieces in the impact pass. */
  impactTop?: number;
  onProgress?: (event: ProgressEvent) => void;
}

export type ProgressEvent =
  | {type: 'baseline'; run: number; of: number}
  | {type: 'analysed'}
  | {type: 'impact-plan'; pieces: number; runs: number}
  | {type: 'impact'; piece: string; index: number; of: number; run: number; runsPerPiece: number};

/** `example.com` → `https://example.com/` */
export function normalizeStoreUrl(input: string): string {
  const trimmed = input.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const url = new URL(withProtocol);
  if (!/^https?:$/.test(url.protocol)) throw new Error(`Not a web address: ${input}`);
  return url.href;
}

export async function runGambit(input: string, options: GambitOptions = {}): Promise<Report> {
  const url = normalizeStoreUrl(input);
  const runs = Math.max(1, Math.floor(options.runs ?? 1));
  const baselineRuns = options.impact ? runs : 1;
  const progress = options.onProgress ?? (() => {});

  const baseline: RunData[] = [];
  for (let i = 0; i < baselineRuns; i++) {
    progress({type: 'baseline', run: i + 1, of: baselineRuns});
    baseline.push(await runLighthouse(url, options));
  }
  // With several runs, attribute and report the median one (by main-thread time).
  const first = [...baseline].sort((a, b) => a.totalMainThreadMs - b.totalMainThreadMs)[Math.floor(baseline.length / 2)]!;
  const analysis = analyze(first);
  progress({type: 'analysed'});

  const warnings: string[] = [...first.warnings];
  if (!first.html) warnings.push('no-html');
  if (!analysis.facts.isShopify) warnings.push('not-shopify');
  else if (analysis.facts.headless) warnings.push('headless');

  let impact: Report['impact'];
  if (options.impact) {
    const summaries: RunSummary[] = baseline.map(summarize);
    const candidates = impactCandidates(analysis.pieces, options.impactTop);
    progress({type: 'impact-plan', pieces: candidates.length, runs: candidates.length * runs});
    for (const [index, piece] of candidates.entries()) {
      const blocked: RunSummary[] = [];
      for (let r = 0; r < runs; r++) {
        progress({type: 'impact', piece: piece.name, index: index + 1, of: candidates.length, run: r + 1, runsPerPiece: runs});
        blocked.push(summarize(await runLighthouse(url, {...options, blockedUrlPatterns: piece.blockPatterns})));
      }
      piece.impact = estimate(summaries, blocked, piece.blockPatterns);
    }
    impact = {runs, baseline: baselineSpread(summaries)};
  }

  return {
    tool: {name: 'gambit', version: VERSION, lighthouseVersion: first.lighthouseVersion},
    url,
    finalUrl: first.finalUrl,
    fetchTime: first.fetchTime,
    lang: options.lang ?? 'en',
    formFactor: first.formFactor,
    facts: {
      ...analysis.facts,
      appBlocks: analysis.facts.appBlocks.map(b => ({handle: b.handle, block: b.block})),
    },
    metrics: first.metrics,
    totals: analysis.totals,
    verdict: analysis.verdict,
    pieces: analysis.pieces,
    leftovers: analysis.leftovers,
    impact,
    warnings,
  };
}
