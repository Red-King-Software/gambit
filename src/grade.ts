/**
 * Chess annotations for apps and tags, the 64-square board and the overall verdict.
 *
 * The thresholds are documented, with the measurements behind them, in docs/thresholds.md.
 * Main-thread times are Lighthouse mobile times: observed time multiplied by the simulated
 * 4x CPU slowdown, the same numbers Lighthouse shows in "Reduce JavaScript execution time".
 */
import type {Grade, Piece, Verdict} from './types.js';

export const THRESHOLDS = {
  /** Main-thread milliseconds during page load (Lighthouse mobile). */
  mainThreadMs: {inaccuracy: 150, mistake: 500, blunder: 1000},
  /** Kilobytes transferred (compressed). */
  transferKB: {inaccuracy: 200, mistake: 500, blunder: 1000},
  /** Squares (out of 64) taken by all apps and tags together. */
  boardSquares: {check: 16, checkmate: 32},
} as const;

export const BOARD_SQUARES = 64;

/** Pieces are what a merchant can sacrifice: apps and third-party tags. */
export function isPiece(p: Pick<Piece, 'kind'>): boolean {
  return p.kind === 'app' || p.kind === 'tag';
}

const ORDER: Grade[] = ['good', 'inaccuracy', 'mistake', 'blunder'];

function level(value: number, t: {inaccuracy: number; mistake: number; blunder: number}): Grade {
  if (value >= t.blunder) return 'blunder';
  if (value >= t.mistake) return 'mistake';
  if (value >= t.inaccuracy) return 'inaccuracy';
  return 'good';
}

export function gradePiece(p: Pick<Piece, 'mainThreadMs' | 'transferBytes'>): {grade: Grade; reason?: Piece['gradeReason']} {
  const byTime = level(p.mainThreadMs, THRESHOLDS.mainThreadMs);
  const byBytes = level(p.transferBytes / 1024, THRESHOLDS.transferKB);
  if (byTime === 'good' && byBytes === 'good') return {grade: 'good'};
  return ORDER.indexOf(byTime) >= ORDER.indexOf(byBytes)
    ? {grade: byTime, reason: 'main-thread'}
    : {grade: byBytes, reason: 'transfer'};
}

export const SYMBOL: Record<Grade, string> = {blunder: '??', mistake: '?', inaccuracy: '?!', good: ''};

/**
 * Splits the board between pieces by main-thread time (largest remainder method),
 * so the squares always add up to exactly 64.
 */
export function allocateSquares<T extends {mainThreadMs: number}>(items: T[], squares = BOARD_SQUARES): number[] {
  const total = items.reduce((a, p) => a + Math.max(0, p.mainThreadMs), 0);
  if (total <= 0) return items.map(() => 0);
  const exact = items.map(p => (Math.max(0, p.mainThreadMs) / total) * squares);
  const floor = exact.map(Math.floor);
  let left = squares - floor.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of byRemainder) {
    if (left <= 0) break;
    floor[i]! += 1;
    left--;
  }
  return floor;
}

export function verdict(pieces: Pick<Piece, 'kind' | 'grade' | 'squares'>[]): Verdict {
  const own = pieces.filter(isPiece);
  const squares = own.reduce((a, p) => a + p.squares, 0);
  if (own.some(p => p.grade === 'blunder') || squares >= THRESHOLDS.boardSquares.checkmate) return 'checkmate';
  if (own.some(p => p.grade === 'mistake') || squares >= THRESHOLDS.boardSquares.check) return 'check';
  return 'good-position';
}
