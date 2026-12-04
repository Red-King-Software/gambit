/**
 * Weight of each app and tag, the share of processor time they take together, and the verdict.
 *
 * The thresholds are documented, with the measurements behind them, in docs/thresholds.md.
 * Main-thread times are Lighthouse mobile times: observed time multiplied by the simulated
 * 4x CPU slowdown, the same numbers Lighthouse shows in "Reduce JavaScript execution time".
 */
import type {Grade, Piece, Verdict} from './types.js';

export const THRESHOLDS = {
  /** Main-thread milliseconds during page load (Lighthouse mobile). */
  mainThreadMs: {aBitHeavy: 150, heavy: 500, veryHeavy: 1000},
  /** Kilobytes transferred (compressed). */
  transferKB: {aBitHeavy: 200, heavy: 500, veryHeavy: 1000},
  /** Whole percent of the processor time taken by all apps and tags together. */
  appsPercent: {heavy: 25, tooHeavy: 50},
} as const;

/** Apps and third-party tags: the parts of the page a merchant can remove. */
export function isPiece(p: Pick<Piece, 'kind'>): boolean {
  return p.kind === 'app' || p.kind === 'tag';
}

const ORDER: Grade[] = ['light', 'a-bit-heavy', 'heavy', 'very-heavy'];

function level(value: number, t: {aBitHeavy: number; heavy: number; veryHeavy: number}): Grade {
  if (value >= t.veryHeavy) return 'very-heavy';
  if (value >= t.heavy) return 'heavy';
  if (value >= t.aBitHeavy) return 'a-bit-heavy';
  return 'light';
}

export function gradePiece(p: Pick<Piece, 'mainThreadMs' | 'transferBytes'>): {grade: Grade; reason?: Piece['gradeReason']} {
  const byTime = level(p.mainThreadMs, THRESHOLDS.mainThreadMs);
  const byBytes = level(p.transferBytes / 1024, THRESHOLDS.transferKB);
  if (byTime === 'light' && byBytes === 'light') return {grade: 'light'};
  return ORDER.indexOf(byTime) >= ORDER.indexOf(byBytes)
    ? {grade: byTime, reason: 'main-thread'}
    : {grade: byBytes, reason: 'transfer'};
}

/**
 * Splits `total` (100 by default) between items by main-thread time with the largest remainder
 * method, so the whole numbers always add up to exactly `total`.
 */
export function allocatePercents<T extends {mainThreadMs: number}>(items: T[], total = 100): number[] {
  const sum = items.reduce((a, p) => a + Math.max(0, p.mainThreadMs), 0);
  if (sum <= 0) return items.map(() => 0);
  const exact = items.map(p => (Math.max(0, p.mainThreadMs) / sum) * total);
  const floor = exact.map(Math.floor);
  let left = total - floor.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of byRemainder) {
    if (left <= 0) break;
    floor[i]! += 1;
    left--;
  }
  return floor;
}

/** How processor time splits: all apps and tags together, then every other owner on its own. */
export interface TimeSplit<T> {
  appsMs: number;
  /** Whole percent; with the others it adds up to 100. */
  appsPercent: number;
  /** Every other owner that used processor time, longest first. */
  others: {piece: T; ms: number; percent: number}[];
}

/** The split behind the verdict, the share bar and `totals.appsPercent`, so they always agree. */
export function splitTime<T extends Pick<Piece, 'kind' | 'mainThreadMs'>>(pieces: T[]): TimeSplit<T> {
  const appsMs = pieces.filter(isPiece).reduce((a, p) => a + Math.max(0, p.mainThreadMs), 0);
  const rest = pieces.filter(p => !isPiece(p) && p.mainThreadMs > 0).sort((a, b) => b.mainThreadMs - a.mainThreadMs);
  const percents = allocatePercents([{mainThreadMs: appsMs}, ...rest]);
  return {
    appsMs,
    appsPercent: percents[0]!,
    others: rest.map((piece, i) => ({piece, ms: piece.mainThreadMs, percent: percents[i + 1]!})),
  };
}

export function verdict(pieces: Pick<Piece, 'kind' | 'grade' | 'mainThreadMs'>[]): Verdict {
  const own = pieces.filter(isPiece);
  const percent = splitTime(pieces).appsPercent;
  if (own.some(p => p.grade === 'very-heavy') || percent >= THRESHOLDS.appsPercent.tooHeavy) return 'too-heavy';
  if (own.some(p => p.grade === 'heavy') || percent >= THRESHOLDS.appsPercent.heavy) return 'heavy';
  return 'light';
}
