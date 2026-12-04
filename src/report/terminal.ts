/**
 * Terminal summary: the verdict in a sentence, who takes the processor time, the page numbers
 * and the heaviest apps and tags with their weight in words. With mobile and desktop it shows
 * both side by side. Lines fit in 80 columns.
 */
import {isPiece} from '../grade.js';
import {formatKB, formatMs, formatPercent, strings, type Rating, type Strings} from '../i18n.js';
import type {FormFactor, Grade, Leftover, Piece, Report} from '../types.js';
import {ownerLabel} from './html.js';
import {METRIC_LIMITS, buildShare, byProfile, rateBelow, rateScore, type Share} from './summary.js';

export interface TerminalOptions {
  color: boolean;
  /** Columns to wrap at (default 80). */
  width?: number;
}

const RESET = '\x1b[0m';
const BAR_CELLS = 50;
const NAME_WIDTH = 24;
const TOP_PIECES = 10;
// Text colours chosen for at least 4:1 contrast on white and on the dark defaults of Windows
// Terminal and VS Code (#0c0c0c, #1e1e1e): the terminal background is unknown.
const GREEN = '#2a8e60';
const AMBER = '#a7730f';
const RED = '#de4851';
const GRADE_COLOR: Record<Grade, string> = {'very-heavy': RED, heavy: RED, 'a-bit-heavy': AMBER, light: GREEN};
const RATING_COLOR: Record<Rating, string> = {good: GREEN, average: AMBER, poor: RED};
const VERDICT_COLOR = {light: GREEN, heavy: AMBER, 'too-heavy': RED} as const;

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
/** Length as the terminal shows it, without colour codes. */
const visible = (s: string) => [...s.replace(/\x1b\[[0-9;]*m/g, '')].length;
const padEnd = (s: string, n: number) => s + ' '.repeat(Math.max(0, n - visible(s)));
const padStart = (s: string, n: number) => ' '.repeat(Math.max(0, n - visible(s))) + s;
const fit = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join('')}…` : padEnd(s, n));

export function useColor(stream: NodeJS.WriteStream): boolean {
  if ('NO_COLOR' in process.env) return false;
  if (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0') return true;
  return Boolean(stream.isTTY);
}

/** Joins items with `sep`, starting a new line before one that would pass `width`. */
function wrapItems(items: string[], sep: string, width: number, indent = '  '): string[] {
  const lines: string[] = [];
  let current = '';
  for (const item of items) {
    const next = current ? `${current}${sep}${item}` : item;
    if (current && visible(indent + next) > width) {
      lines.push(indent + current);
      current = item;
    } else {
      current = next;
    }
  }
  if (current) lines.push(indent + current);
  return lines;
}

function painter(color: boolean) {
  const c = (code: string, text: string) => (color ? `\x1b[${code}m${text}${RESET}` : text);
  return {
    bold: (s: string) => c('1', s),
    dim: (s: string) => c('2', s),
    fg: (hex: string, s: string) => {
      if (!color) return s;
      const [r, g, b] = rgb(hex);
      return `\x1b[38;2;${r};${g};${b}m${s}${RESET}`;
    },
    cells: (hex: string, n: number) => {
      if (!color || n <= 0) return '';
      const [r, g, b] = rgb(hex);
      return `\x1b[48;2;${r};${g};${b}m${' '.repeat(n)}${RESET}`;
    },
  };
}
type Painter = ReturnType<typeof painter>;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Logo, store and Lighthouse version. */
function header(report: Report, t: Strings, p: Painter, profile?: string): string[] {
  const details = profile ? `${profile}, Lighthouse ${report.tool.lighthouseVersion}` : `Lighthouse ${report.tool.lighthouseVersion}`;
  return ['', `  ${p.fg('#c8102e', '▲▲▲')} ${p.bold('GAMBIT')}  ${p.dim(t.tagline)}`, '', `  ${p.bold(hostOf(report.finalUrl))}  ${p.dim(`(${details})`)}`, ''];
}

/** The heaviest app or tag worth starting with, and how much it takes. */
function startWith(report: Report, t: Strings): {name: string; amount: string} | undefined {
  const first = report.pieces.filter(isPiece).find(p => p.grade && p.grade !== 'light');
  if (!first) return undefined;
  const amount = first.gradeReason === 'transfer' ? t.amountBytes(formatKB(first.transferBytes, report.lang)) : t.amountTime(formatMs(first.mainThreadMs, report.lang));
  return {name: ownerLabel(first, report, t), amount};
}

/** One coloured bar (with colour on) and its legend in words. */
function shareLines(share: Share, t: Strings, p: Painter, color: boolean, width: number, lang: Report['lang']): string[] {
  const lines: string[] = [];
  if (color && share.segments.length) {
    const widths = share.segments.map(s => Math.max(1, Math.round((s.ms / share.totalMs) * BAR_CELLS)));
    lines.push(`  ${share.segments.map((s, i) => p.cells(s.color, widths[i]!)).join('')}`);
  }
  const legend = share.segments.map(s => {
    const name = s.id === 'pieces' ? t.shareApps : t.kind[s.id];
    return `${color ? `${p.cells(s.color, 2)} ` : ''}${name} ${p.bold(formatPercent(s.percent, lang))}`;
  });
  lines.push(...wrapItems(legend, '   ', width));
  return lines;
}

/** Each page number with a plain rating, or null when Lighthouse did not give it. */
function pageNumbers(report: Report, t: Strings): [label: string, value: string, rating: Rating | null][] {
  const m = report.metrics;
  const lang = report.lang;
  const limits = METRIC_LIMITS[report.formFactor ?? 'mobile'];
  return [
    [t.metrics.score, m.performanceScore === null ? '-' : `${m.performanceScore}/100`, m.performanceScore === null ? null : rateScore(m.performanceScore)],
    [t.metrics.lcp, m.lcp === null ? '-' : formatMs(m.lcp, lang), m.lcp === null ? null : rateBelow(m.lcp, limits.lcpMs)],
    [t.metrics.tbt, m.tbt === null ? '-' : formatMs(m.tbt, lang), m.tbt === null ? null : rateBelow(m.tbt, limits.tbtMs)],
    [t.metrics.transfer, formatKB(report.totals.transferBytes, lang), rateBelow(report.totals.transferBytes / 1024, limits.transferKB)],
  ];
}

const leftoverKey = (l: Leftover) => `${l.type}:${l.library ?? ''}:${[...l.pieceIds].sort().join(',')}`;

/** The terminal summary for one profile, or for mobile and desktop side by side. */
export function renderTerminal(input: Report | Report[], opts: TerminalOptions): string {
  const reports = byProfile(input);
  return reports.length > 1 ? renderProfiles(reports, opts) : renderOne(reports[0]!, opts);
}

function renderOne(report: Report, opts: TerminalOptions): string {
  const t = strings(report.lang);
  const lang = report.lang;
  const width = opts.width ?? 80;
  const p = painter(opts.color);
  const text = (s: string) => wrapItems(s.split(' '), ' ', width);

  const share = buildShare(report.pieces);
  const lines: string[] = header(report, t, p, t.profile[report.formFactor ?? 'mobile']);
  lines.push(`  ${p.bold(p.fg(VERDICT_COLOR[report.verdict], t.verdict[report.verdict]))}`);
  lines.push(...text(t.shareSummary(share.piecesCount, formatPercent(share.piecesPercent, lang))));
  const start = startWith(report, t);
  if (start) lines.push(...text(t.startWith(start.name, start.amount)));
  for (const w of report.warnings) if (t.warnings[w]) lines.push(...wrapItems([p.fg(AMBER, '!'), ...t.warnings[w]!.split(' ')], ' ', width));
  lines.push('');

  // Who takes the time: one bar, and its legend in words.
  lines.push(`  ${p.bold(t.shareTitle)} ${p.dim(`(${formatMs(share.totalMs, lang)})`)}`);
  lines.push(...shareLines(share, t, p, opts.color, width, lang));
  lines.push('');

  // Page numbers in columns, each with a plain rating.
  const numbers = pageNumbers(report, t).filter(([, , rating]) => rating !== null);
  const labelWidth = Math.max(...numbers.map(([label]) => visible(label)));
  const valueWidth = Math.max(...numbers.map(([, value]) => visible(value)));
  for (const [label, value, rating] of numbers) {
    lines.push(`  ${padEnd(label, labelWidth)}  ${p.bold(padStart(value, valueWidth))}  ${p.fg(RATING_COLOR[rating!], t.rating[rating!])}`);
  }
  lines.push('');

  // Heaviest apps and tags, with their weight in words.
  const pieces = report.pieces.filter(isPiece);
  const top = pieces.filter(x => x.mainThreadMs > 0 || x.transferBytes > 0).slice(0, TOP_PIECES);
  lines.push(`  ${p.bold(t.cli.topPieces)}`);
  if (!top.length) lines.push(`  ${p.dim(t.cli.nothing)}`);
  else {
    const label = (x: Piece) => ownerLabel(x, report, t);
    const weightWidth = Math.max(...Object.values(t.grade).map(g => visible(g)), visible(t.cli.columns.weight));
    const nameWidth = Math.min(NAME_WIDTH, Math.max(...top.map(x => visible(label(x))), visible(t.cli.columns.piece)));
    const cols = t.cli.columns;
    lines.push(p.dim(`  ${padEnd(cols.weight, weightWidth)}  ${padEnd(cols.piece, nameWidth)}  ${padStart(cols.time, 7)}  ${padStart(cols.data, 8)}${report.impact ? `  ${cols.impact}` : ''}`));
    for (const x of top) {
      const grade = x.grade ?? 'light';
      const impact = x.impact
        ? `  ${x.impact.withinNoise ? p.dim(`(${t.impactWithinNoise})`) : p.fg(GREEN, `-${formatMs(Math.max(0, x.impact.mainThreadMs), lang)}`)}`
        : report.impact
          ? `  ${p.dim('-')}`
          : '';
      lines.push(
        `  ${p.fg(GRADE_COLOR[grade], padEnd(t.grade[grade], weightWidth))}  ${fit(label(x), nameWidth)}  ${padStart(formatMs(x.mainThreadMs, lang), 7)}  ${padStart(formatKB(x.transferBytes, lang), 8)}${impact}`,
      );
    }
  }
  if (report.leftovers.length) {
    lines.push('');
    lines.push(`  ${p.fg(AMBER, '!')} ${t.cli.leftovers(report.leftovers.length)}`);
  }
  lines.push('');
  return lines.join('\n');
}

/** Mobile and desktop together: verdicts, shares, page numbers and apps side by side. */
function renderProfiles(reports: Report[], opts: TerminalOptions): string {
  const first = reports[0]!;
  const lang = first.lang;
  const t = strings(lang);
  const width = opts.width ?? 80;
  const p = painter(opts.color);
  const ff = (r: Report): FormFactor => r.formFactor ?? 'mobile';
  const titles = reports.map(r => t.profileTitle[ff(r)]);
  const titleWidth = Math.max(...titles.map(visible)) + 2;
  const lines: string[] = header(first, t, p);

  // A verdict for each profile, then where to start.
  for (const [i, r] of reports.entries()) {
    const share = buildShare(r.pieces);
    lines.push(`  ${p.bold(padEnd(titles[i]!, titleWidth))}${p.bold(p.fg(VERDICT_COLOR[r.verdict], t.verdict[r.verdict]))}`);
    lines.push(...wrapItems(t.shareSummary(share.piecesCount, formatPercent(share.piecesPercent, lang)).split(' '), ' ', width, ' '.repeat(2 + titleWidth)));
  }
  const withStart = reports.find(r => startWith(r, t));
  if (withStart) {
    const start = startWith(withStart, t)!;
    lines.push(...wrapItems(t.cli.startWithOn(start.name, start.amount, t.profile[ff(withStart)]).split(' '), ' ', width));
  }
  const warnings = [...new Set(reports.flatMap(r => r.warnings))];
  for (const w of warnings) if (t.warnings[w]) lines.push(...wrapItems([p.fg(AMBER, '!'), ...t.warnings[w]!.split(' ')], ' ', width));
  lines.push('');

  // Who takes the time, for each profile.
  lines.push(`  ${p.bold(t.shareTitle)}`);
  for (const [i, r] of reports.entries()) {
    const share = buildShare(r.pieces);
    lines.push(`  ${titles[i]} ${p.dim(`(${formatMs(share.totalMs, lang)})`)}`);
    lines.push(...shareLines(share, t, p, opts.color, width, lang));
  }
  lines.push('');

  // Page numbers: one column of value and rating per profile.
  const numbers = reports.map(r => pageNumbers(r, t));
  const labels = numbers[0]!.map(([label]) => label);
  const labelWidth = Math.max(...labels.map(visible));
  const valueWidth = Math.max(...numbers.flat().map(([, value]) => visible(value)));
  const ratingWidth = Math.max(...Object.values(t.rating).map(visible));
  const block = valueWidth + 2 + ratingWidth;
  lines.push(p.dim(`  ${' '.repeat(labelWidth)}  ${titles.map(x => padStart(x, valueWidth)).map(x => padEnd(x, block)).join('   ')}`.trimEnd()));
  for (const [row, label] of labels.entries()) {
    const cells = numbers.map(list => {
      const [, value, rating] = list[row]!;
      return `${p.bold(padStart(value, valueWidth))}  ${rating ? p.fg(RATING_COLOR[rating], padEnd(t.rating[rating], ratingWidth)) : ' '.repeat(ratingWidth)}`;
    });
    lines.push(`  ${padEnd(label, labelWidth)}  ${cells.join('   ')}`.trimEnd());
  }
  lines.push('');

  // Heaviest apps and tags: weight from the first profile, time in each one.
  const byId = reports.map(r => new Map(r.pieces.filter(isPiece).map(x => [x.id, x])));
  const ids = [...new Set(reports.flatMap(r => r.pieces.filter(x => isPiece(x) && (x.mainThreadMs > 0 || x.transferBytes > 0)).map(x => x.id)))];
  const timeOf = (i: number, id: string) => byId[i]!.get(id)?.mainThreadMs ?? 0;
  ids.sort((a, b) => timeOf(0, b) - timeOf(0, a) || timeOf(1, b) - timeOf(1, a));
  const top = ids.slice(0, TOP_PIECES);
  lines.push(`  ${p.bold(t.cli.topPieces)} ${p.dim(`(${t.cli.weightOn(t.profile[ff(first)])})`)}`);
  if (!top.length) lines.push(`  ${p.dim(t.cli.nothing)}`);
  else {
    const cols = t.cli.columns;
    const any = (id: string) => byId.map(m => m.get(id)).find(Boolean)!;
    const owner = (id: string) => byId.findIndex(m => m.has(id));
    const label = (id: string) => ownerLabel(any(id), reports[owner(id)]!, t);
    const weightWidth = Math.max(...Object.values(t.grade).map(visible), visible(cols.weight));
    const nameWidth = Math.min(NAME_WIDTH, Math.max(...top.map(id => visible(label(id))), visible(cols.piece)));
    const timeWidth = Math.max(7, ...titles.map(visible));
    lines.push(p.dim(`  ${padEnd(cols.weight, weightWidth)}  ${padEnd(cols.piece, nameWidth)}  ${titles.map(x => padStart(x, timeWidth)).join('  ')}  ${padStart(cols.data, 8)}`));
    for (const id of top) {
      const main = byId[0]!.get(id);
      const grade = main?.grade;
      const weight = grade ? p.fg(GRADE_COLOR[grade], padEnd(t.grade[grade], weightWidth)) : p.dim(padEnd('-', weightWidth));
      const times = byId.map(m => padStart(m.has(id) ? formatMs(m.get(id)!.mainThreadMs, lang) : '-', timeWidth));
      lines.push(`  ${weight}  ${fit(label(id), nameWidth)}  ${times.join('  ')}  ${padStart(formatKB(any(id).transferBytes, lang), 8)}`);
    }
  }

  // What blocking each app would save, in each profile where --impact ran.
  if (reports.some(r => r.impact)) {
    const tested = [...new Set(reports.flatMap(r => r.pieces.filter(x => x.impact).map(x => x.id)))];
    const gainWidth = Math.max(...titles.map(visible), visible(`(${t.impactWithinNoise})`));
    lines.push('', `  ${p.bold(t.impactTitle)}`);
    lines.push(p.dim(`  ${' '.repeat(NAME_WIDTH)}  ${titles.map(x => padStart(x, gainWidth)).join('  ')}`));
    for (const id of tested) {
      const owner = byId.findIndex(m => m.get(id)?.impact);
      const name = ownerLabel(byId[owner]!.get(id)!, reports[owner]!, t);
      const gains = byId.map(m => {
        const i = m.get(id)?.impact;
        if (!i) return padStart(p.dim('-'), gainWidth);
        return padStart(i.withinNoise ? p.dim(`(${t.impactWithinNoise})`) : p.fg(GREEN, `-${formatMs(Math.max(0, i.mainThreadMs), lang)}`), gainWidth);
      });
      lines.push(`  ${fit(name, NAME_WIDTH)}  ${gains.join('  ')}`);
    }
  }

  const leftovers = new Set(reports.flatMap(r => r.leftovers.map(leftoverKey))).size;
  if (leftovers) {
    lines.push('');
    lines.push(`  ${p.fg(AMBER, '!')} ${t.cli.leftovers(leftovers)}`);
  }
  lines.push('');
  return lines.join('\n');
}

/** The text colours above, for other terminal outputs (`gambit compare`). */
export const TEXT_COLORS = {green: GREEN, amber: AMBER, red: RED} as const;
