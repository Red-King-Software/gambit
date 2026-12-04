/**
 * Compares two Gambit reports of the same page, before and after a change (an app removed, a
 * theme update...). Each report is usually a single Lighthouse load, and two loads of the same
 * unchanged page already differ, so every change is checked against a margin of noise.
 */
import {readFileSync} from 'node:fs';
import {isPiece} from './grade.js';
import {strings, type Lang} from './i18n.js';
import type {FormFactor, Grade, Kind, Metrics, Piece, Report, Verdict} from './types.js';

/**
 * Margins of noise between two single loads of the same page, from 17 stores loaded twice with
 * nothing changed (see docs/thresholds.md). In at least 9 of 10 cases the difference was no bigger.
 * `relative` margins are a share of the value before; `points` are absolute.
 */
export const COMPARE_MARGINS = {
  /** Speed score, in points. */
  score: {points: 10},
  lcp: {relative: 0.5},
  tbt: {relative: 0.7},
  transferBytes: {relative: 0.05},
  mainThreadMs: {relative: 0.25},
  /** Share of processor time taken by apps and tags, in percentage points. */
  appsPercent: {points: 5},
  /** One app or tag: the larger of `ms` and `relative` of its time before. */
  piece: {ms: 50, relative: 0.3},
} as const;

type PageNumber = keyof Omit<typeof COMPARE_MARGINS, 'piece'>;

export interface ReportSide {
  url: string;
  fetchTime: string;
  formFactor: FormFactor;
  lighthouseVersion: string;
  verdict: Verdict;
  appsPercent: number;
  metrics: Metrics;
  mainThreadMs: number;
  transferBytes: number;
}

/** One page number before and after. `change` is after minus before; null if either is missing. */
export interface NumberChange {
  before: number | null;
  after: number | null;
  change: number | null;
  /** Changes smaller than this, in the number's own unit, may be noise. Null if before is missing. */
  margin: number | null;
  withinNoise: boolean;
}

export interface PieceSide {
  mainThreadMs: number;
  transferBytes: number;
  requests: number;
  grade?: Grade;
}

export interface PieceChange {
  id: string;
  kind: Kind;
  name: string;
  /** `gone`: loaded nothing after; `new`: loaded nothing before; `kept`: loaded in both. */
  status: 'gone' | 'new' | 'kept';
  before?: PieceSide;
  after?: PieceSide;
  /** After minus before: negative is a saving. */
  mainThreadMs: number;
  transferBytes: number;
  /** For kept ones: changes in processor time smaller than this many ms may be noise. */
  marginMs: number | null;
  /** For kept ones: the change in processor time is no bigger than `marginMs`. */
  withinNoise: boolean;
}

export type CompareWarning = 'different-page' | 'different-profile' | 'different-lighthouse' | 'before-is-newer';

export interface Comparison {
  tool: {name: 'gambit'; version: string};
  before: ReportSide;
  after: ReportSide;
  page: {
    score: NumberChange;
    lcp: NumberChange;
    tbt: NumberChange;
    transferBytes: NumberChange;
    mainThreadMs: NumberChange;
    appsPercent: NumberChange;
  };
  /** Apps and tags only, gone first, then new, then kept by size of change. */
  pieces: PieceChange[];
  warnings: CompareWarning[];
}

function side(r: Report): ReportSide {
  return {
    url: r.finalUrl || r.url,
    fetchTime: r.fetchTime,
    formFactor: r.formFactor ?? 'mobile',
    lighthouseVersion: r.tool.lighthouseVersion,
    verdict: r.verdict,
    appsPercent: r.totals.appsPercent,
    metrics: r.metrics,
    mainThreadMs: r.totals.mainThreadMs,
    transferBytes: r.totals.transferBytes,
  };
}

function numberChange(name: PageNumber, before: number | null | undefined, after: number | null | undefined): NumberChange {
  const b = before ?? null;
  const a = after ?? null;
  const m: {points?: number; relative?: number} = COMPARE_MARGINS[name];
  const margin = b === null ? null : (m.points ?? Math.abs(b) * (m.relative ?? 0));
  if (b === null || a === null) return {before: b, after: a, change: null, margin, withinNoise: false};
  const change = a - b;
  return {before: b, after: a, change, margin, withinNoise: Math.abs(change) <= margin!};
}

/** Margin of noise for the processor time of one app or tag that loaded in both reports. */
export function pieceMargin(beforeMs: number): number {
  return Math.max(COMPARE_MARGINS.piece.ms, beforeMs * COMPARE_MARGINS.piece.relative);
}

const loaded = (p: Piece | undefined) => Boolean(p && (p.mainThreadMs > 0 || p.transferBytes > 0 || p.requests > 0));
const pieceSide = (p: Piece): PieceSide => ({mainThreadMs: p.mainThreadMs, transferBytes: p.transferBytes, requests: p.requests, grade: p.grade});

function pathOf(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}`;
  } catch {
    return url;
  }
}

export function compareReports(before: Report, after: Report, version = '0.0.0'): Comparison {
  const b = side(before);
  const a = side(after);

  const beforeById = new Map(before.pieces.filter(isPiece).map(p => [p.id, p]));
  const afterById = new Map(after.pieces.filter(isPiece).map(p => [p.id, p]));
  const ids = [...new Set([...beforeById.keys(), ...afterById.keys()])];

  const pieces: PieceChange[] = [];
  for (const id of ids) {
    const pb = beforeById.get(id);
    const pa = afterById.get(id);
    if (!loaded(pb) && !loaded(pa)) continue;
    const status: PieceChange['status'] = !loaded(pa) ? 'gone' : !loaded(pb) ? 'new' : 'kept';
    const ref = (pa ?? pb)!;
    const mainThreadMs = (pa?.mainThreadMs ?? 0) - (pb?.mainThreadMs ?? 0);
    const marginMs = status === 'kept' ? pieceMargin(pb!.mainThreadMs) : null;
    pieces.push({
      id,
      kind: ref.kind,
      name: ref.name,
      status,
      before: loaded(pb) ? pieceSide(pb!) : undefined,
      after: loaded(pa) ? pieceSide(pa!) : undefined,
      mainThreadMs,
      transferBytes: (pa?.transferBytes ?? 0) - (pb?.transferBytes ?? 0),
      marginMs,
      withinNoise: marginMs !== null && Math.abs(mainThreadMs) <= marginMs,
    });
  }
  const order = {gone: 0, new: 1, kept: 2};
  pieces.sort((x, y) => order[x.status] - order[y.status] || Math.abs(y.mainThreadMs) - Math.abs(x.mainThreadMs) || Math.abs(y.transferBytes) - Math.abs(x.transferBytes));

  const warnings: CompareWarning[] = [];
  if (pathOf(b.url) !== pathOf(a.url)) warnings.push('different-page');
  if (b.formFactor !== a.formFactor) warnings.push('different-profile');
  if (b.lighthouseVersion !== a.lighthouseVersion) warnings.push('different-lighthouse');
  if (Date.parse(b.fetchTime) > Date.parse(a.fetchTime)) warnings.push('before-is-newer');

  return {
    tool: {name: 'gambit', version},
    before: b,
    after: a,
    page: {
      score: numberChange('score', b.metrics.performanceScore, a.metrics.performanceScore),
      lcp: numberChange('lcp', b.metrics.lcp, a.metrics.lcp),
      tbt: numberChange('tbt', b.metrics.tbt, a.metrics.tbt),
      transferBytes: numberChange('transferBytes', b.transferBytes, a.transferBytes),
      mainThreadMs: numberChange('mainThreadMs', b.mainThreadMs, a.mainThreadMs),
      appsPercent: numberChange('appsPercent', b.appsPercent, a.appsPercent),
    },
    pieces,
    warnings,
  };
}

const VERDICTS = new Set<string>(['light', 'heavy', 'too-heavy']);

/** Reads a JSON report saved by Gambit, or throws an error that says which file is wrong. */
export function readReport(path: string, lang: Lang = 'en'): Report {
  let data: Partial<Report> | undefined;
  try {
    data = JSON.parse(readFileSync(path, 'utf8')) as Partial<Report>;
  } catch {
    data = undefined;
  }
  if (data?.tool?.name !== 'gambit' || !Array.isArray(data.pieces) || !data.totals || !data.metrics || !VERDICTS.has(data.verdict ?? '')) {
    throw new Error(strings(lang).compare.unreadable(path));
  }
  return data as Report;
}
