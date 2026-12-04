/**
 * --impact: measures the page again with each app blocked and estimates what you would win.
 *
 * Lighthouse results vary from run to run (network, CPU, A/B tests, ads...). Gambit compares
 * medians and flags any estimate smaller than the variation it saw between baseline runs, or,
 * with a single run, smaller than the noise measured between two loads of the same page (25% of
 * the processor time), as "within noise".
 */
import {COMPARE_MARGINS} from './compare.js';
import {isPiece} from './grade.js';
import type {RunData} from './lighthouse.js';
import type {BaselineSpread, ImpactResult, Piece} from './types.js';

/**
 * With a single run Gambit cannot measure noise, so it uses what we measured between two loads of
 * the same unchanged page (docs/thresholds.md), the same margin as `gambit compare`.
 */
export const SINGLE_RUN_NOISE = COMPARE_MARGINS.mainThreadMs.relative;

export interface RunSummary {
  mainThreadMs: number;
  tbtMs: number | null;
  lcpMs: number | null;
  transferBytes: number;
  score: number | null;
}

export function summarize(run: RunData): RunSummary {
  return {
    mainThreadMs: run.totalMainThreadMs,
    tbtMs: run.metrics.tbt,
    lcpMs: run.metrics.lcp,
    transferBytes: run.records.reduce((a, r) => a + r.transferSize, 0),
    score: run.metrics.performanceScore,
  };
}

export function median(values: number[]): number {
  if (!values.length) return Number.NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function medianOf(runs: RunSummary[], key: keyof RunSummary): number | null {
  const values = runs.map(r => r[key]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return values.length ? median(values) : null;
}

function spreadOf(runs: RunSummary[], key: keyof RunSummary): [number, number] | null {
  const values = runs.map(r => r[key]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return values.length ? [Math.min(...values), Math.max(...values)] : null;
}

export function baselineSpread(runs: RunSummary[]): BaselineSpread {
  return {
    mainThreadMs: spreadOf(runs, 'mainThreadMs') ?? [0, 0],
    tbtMs: spreadOf(runs, 'tbtMs'),
    lcpMs: spreadOf(runs, 'lcpMs'),
    scorePoints: spreadOf(runs, 'score'),
  };
}

/** Estimated savings of blocking a piece: baseline median minus blocked median. */
export function estimate(baseline: RunSummary[], blocked: RunSummary[], patterns: string[]): ImpactResult {
  const diff = (key: keyof RunSummary) => {
    const a = medianOf(baseline, key);
    const b = medianOf(blocked, key);
    return a === null || b === null ? null : a - b;
  };
  const mainThreadMs = diff('mainThreadMs') ?? 0;
  const base = medianOf(baseline, 'mainThreadMs') ?? 0;
  const spread = spreadOf(baseline, 'mainThreadMs');
  const noise = baseline.length > 1 && spread ? Math.max(spread[1] - spread[0], 0) : base * SINGLE_RUN_NOISE;
  const score = diff('score');
  return {
    runs: blocked.length,
    mainThreadMs,
    tbtMs: diff('tbtMs'),
    lcpMs: diff('lcpMs'),
    transferBytes: diff('transferBytes') ?? 0,
    // Positive means the score goes up without the piece.
    scorePoints: score === null ? null : -score,
    withinNoise: Math.abs(mainThreadMs) < noise,
    patterns,
  };
}

/** Which pieces to test: every app, plus tags that got an annotation, heaviest first. */
export function impactCandidates(pieces: Piece[], top?: number): Piece[] {
  const list = pieces
    .filter(p => isPiece(p) && p.blockPatterns.length > 0)
    .filter(p => p.kind === 'app' ? p.mainThreadMs > 0 || p.transferBytes > 0 : p.grade !== 'light')
    .sort((a, b) => b.mainThreadMs - a.mainThreadMs || b.transferBytes - a.transferBytes);
  return top && top > 0 ? list.slice(0, top) : list;
}
