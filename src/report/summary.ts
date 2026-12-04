/**
 * Shared summary model for the HTML and terminal reports: how processor time splits between
 * apps and tags and the rest of the page, and how the page-level numbers rate.
 */
import {THRESHOLDS, isPiece, splitTime} from '../grade.js';
import type {GlossaryNumbers, Rating} from '../i18n.js';
import type {FormFactor, Kind, Piece, Report} from '../types.js';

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

/** Uses the same split as the verdict (splitTime), so the bar and the verdict always agree. */
export function buildShare(pieces: Piece[]): Share {
  const split = splitTime(pieces);
  const segments: ShareSegment[] = [];
  if (split.appsMs > 0) segments.push({id: 'pieces', ms: split.appsMs, percent: split.appsPercent, color: PIECES_COLOR});
  for (const o of split.others) {
    segments.push({id: o.piece.kind, ms: o.ms, percent: o.percent, color: KIND_COLORS[o.piece.kind as keyof typeof KIND_COLORS] ?? '#bcc3cd', piece: o.piece});
  }
  return {
    totalMs: segments.reduce((a, s) => a + s.ms, 0),
    segments,
    piecesCount: pieces.filter(p => isPiece(p) && p.mainThreadMs > 0).length,
    piecesPercent: split.appsPercent,
  };
}

/**
 * Page-level limits from Lighthouse's own scoring for each profile: "good" is where Lighthouse
 * gives 0.9 or more, "poor" is past its median (0.5). See docs/thresholds.md.
 */
export const METRIC_LIMITS = {
  mobile: {
    score: {good: 90, poor: 50},
    lcpMs: {good: 2500, poor: 4000},
    tbtMs: {good: 200, poor: 600},
    transferKB: {good: 2667, poor: 4000},
  },
  desktop: {
    score: {good: 90, poor: 50},
    lcpMs: {good: 1200, poor: 2400},
    tbtMs: {good: 150, poor: 350},
    transferKB: {good: 2667, poor: 4000},
  },
} as const satisfies Record<FormFactor, object>;

/** Higher is better (the score). */
export function rateScore(score: number): Rating {
  const limits = METRIC_LIMITS.mobile.score;
  return score >= limits.good ? 'good' : score >= limits.poor ? 'average' : 'poor';
}

/** Lower is better (times and bytes). */
export function rateBelow(value: number, limits: {good: number; poor: number}): Rating {
  return value <= limits.good ? 'good' : value <= limits.poor ? 'average' : 'poor';
}

export function glossaryNumbers(formFactors: FormFactor | FormFactor[] = 'mobile'): GlossaryNumbers {
  const list = Array.isArray(formFactors) ? formFactors : [formFactors];
  return {
    pages: list.map(f => ({formFactor: f, lcp: METRIC_LIMITS[f].lcpMs, tbt: METRIC_LIMITS[f].tbtMs})),
    ms: THRESHOLDS.mainThreadMs,
    kb: THRESHOLDS.transferKB,
    share: THRESHOLDS.appsPercent,
  };
}

/** Reports of the same page in several profiles, mobile first. Accepts one report too. */
export function byProfile(input: Report | Report[]): Report[] {
  const list = Array.isArray(input) ? [...input] : [input];
  if (!list.length) throw new Error('No report to show');
  const order: Record<FormFactor, number> = {mobile: 0, desktop: 1};
  return list.sort((a, b) => order[a.formFactor ?? 'mobile'] - order[b.formFactor ?? 'mobile']);
}
