/**
 * Shared summary model for the HTML and terminal reports: how processor time splits between
 * apps and tags and the rest of the page, and how the page-level numbers rate.
 */
import {BOARD_SQUARES, THRESHOLDS, allocateSquares, isPiece} from '../grade.js';
import type {GlossaryNumbers, Rating} from '../i18n.js';
import type {Kind, Piece} from '../types.js';

/** Apps and tags are the part a merchant can change, so they get Rojo Rey. */
export const PIECES_COLOR = '#c8102e';

export const KIND_COLORS: Record<Exclude<Kind, 'app' | 'tag'>, string> = {
  shopify: '#a9b8cc',
  page: '#8b95a3',
  theme: '#5f6b7c',
  content: '#bcc3cd',
  browser: '#d5dae1',
};

export interface ShareSegment {
  /** `pieces` for all apps and tags together, otherwise the owner kind. */
  id: 'pieces' | Kind;
  ms: number;
  /** Whole percent; all segments add up to 100. */
  percent: number;
  color: string;
  /** The owner behind a non-app segment (theme, page...). */
  piece?: Piece;
}

export interface Share {
  totalMs: number;
  segments: ShareSegment[];
  /** Apps and tags that used any processor time. */
  piecesCount: number;
  piecesPercent: number;
}

export function buildShare(pieces: Piece[]): Share {
  const own = pieces.filter(isPiece);
  const piecesMs = own.reduce((a, p) => a + Math.max(0, p.mainThreadMs), 0);
  const parts: Omit<ShareSegment, 'percent'>[] = [];
  if (piecesMs > 0) parts.push({id: 'pieces', ms: piecesMs, color: PIECES_COLOR});
  const rest = pieces.filter(p => !isPiece(p) && p.mainThreadMs > 0).sort((a, b) => b.mainThreadMs - a.mainThreadMs);
  for (const p of rest) parts.push({id: p.kind, ms: p.mainThreadMs, color: KIND_COLORS[p.kind as keyof typeof KIND_COLORS] ?? '#bcc3cd', piece: p});
  const percents = allocateSquares(parts.map(s => ({mainThreadMs: s.ms})), 100);
  const segments = parts.map((s, i) => ({...s, percent: percents[i]!}));
  return {
    totalMs: parts.reduce((a, s) => a + s.ms, 0),
    segments,
    piecesCount: own.filter(p => p.mainThreadMs > 0).length,
    piecesPercent: segments.find(s => s.id === 'pieces')?.percent ?? 0,
  };
}

/**
 * Page-level limits from Lighthouse's own scoring: "good" is where Lighthouse gives 0.9 or
 * more, "poor" is past its median (0.5). See docs/thresholds.md.
 */
export const METRIC_LIMITS = {
  score: {good: 90, poor: 50},
  lcpMs: {good: 2500, poor: 4000},
  tbtMs: {good: 200, poor: 600},
  mainThreadMs: {good: 2017, poor: 4000},
  transferKB: {good: 2667, poor: 4000},
} as const;

/** Higher is better (the score). */
export function rateScore(score: number): Rating {
  return score >= METRIC_LIMITS.score.good ? 'good' : score >= METRIC_LIMITS.score.poor ? 'average' : 'poor';
}

/** Lower is better (times and bytes). */
export function rateBelow(value: number, limits: {good: number; poor: number}): Rating {
  return value <= limits.good ? 'good' : value <= limits.poor ? 'average' : 'poor';
}

export function glossaryNumbers(): GlossaryNumbers {
  return {
    ms: THRESHOLDS.mainThreadMs,
    kb: THRESHOLDS.transferKB,
    share: {
      check: Math.round((THRESHOLDS.boardSquares.check / BOARD_SQUARES) * 100),
      checkmate: Math.round((THRESHOLDS.boardSquares.checkmate / BOARD_SQUARES) * 100),
    },
  };
}
