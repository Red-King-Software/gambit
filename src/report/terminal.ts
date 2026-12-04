/**
 * Terminal summary: the verdict in a sentence, who takes the processor time, the page numbers
 * and the heaviest apps and tags with their weight in words. Lines fit in 80 columns.
 */
import {isPiece} from '../grade.js';
import {formatKB, formatMs, formatPercent, strings, type Rating} from '../i18n.js';
import type {Grade, Report} from '../types.js';
import {ownerLabel} from './html.js';
import {METRIC_LIMITS, buildShare, rateBelow, rateScore} from './summary.js';

export interface TerminalOptions {
  color: boolean;
  /** Columns to wrap at (default 80). */
  width?: number;
}

const RESET = '\x1b[0m';
const BAR_CELLS = 50;
const NAME_WIDTH = 24;
// Text colours chosen for at least 4:1 contrast on white and on the dark defaults of Windows
// Terminal and VS Code (#0c0c0c, #1e1e1e): the terminal background is unknown.
const GREEN = '#2a8e60';
const AMBER = '#a7730f';
const RED = '#de4851';
const GRADE_COLOR: Record<Grade, string> = {'very-heavy': RED, heavy: RED, 'a-bit-heavy': AMBER, light: GREEN};
const RATING_COLOR: Record<Rating, string> = {good: GREEN, average: AMBER, poor: RED};

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
/** Length as the terminal shows it, without colour codes. */
const visible = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '').length;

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

export function renderTerminal(report: Report, opts: TerminalOptions): string {
  const t = strings(report.lang);
  const lang = report.lang;
  const width = opts.width ?? 80;
  const c = (code: string, text: string) => (opts.color ? `\x1b[${code}m${text}${RESET}` : text);
  const bold = (s: string) => c('1', s);
  const dim = (s: string) => c('2', s);
  const fg = (hex: string, s: string) => {
    if (!opts.color) return s;
    const [r, g, b] = rgb(hex);
    return `\x1b[38;2;${r};${g};${b}m${s}${RESET}`;
  };
  const cells = (hex: string, n: number) => {
    if (!opts.color || n <= 0) return '';
    const [r, g, b] = rgb(hex);
    return `\x1b[48;2;${r};${g};${b}m${' '.repeat(n)}${RESET}`;
  };
  const text = (s: string) => wrapItems(s.split(' '), ' ', width);

  const share = buildShare(report.pieces);
  const tone = {light: GREEN, heavy: AMBER, 'too-heavy': RED}[report.verdict];
  const lines: string[] = [];
  let host = report.finalUrl;
  try {
    host = new URL(report.finalUrl).hostname.replace(/^www\./, '');
  } catch {
    /* keep */
  }

  lines.push('');
  lines.push(`  ${fg('#c8102e', '▲▲▲')} ${bold('GAMBIT')}  ${dim(t.tagline)}`);
  lines.push('');
  lines.push(`  ${bold(host)}  ${dim(`(${t.profile[report.formFactor]}, Lighthouse ${report.tool.lighthouseVersion})`)}`);
  lines.push('');
  lines.push(`  ${bold(fg(tone, t.verdict[report.verdict]))}`);
  lines.push(...text(t.shareSummary(share.piecesCount, formatPercent(share.piecesPercent, lang))));
  const pieces = report.pieces.filter(isPiece);
  const first = pieces.find(p => p.grade && p.grade !== 'light');
  if (first) {
    const amount = first.gradeReason === 'transfer' ? t.amountBytes(formatKB(first.transferBytes, lang)) : t.amountTime(formatMs(first.mainThreadMs, lang));
    lines.push(...text(t.startWith(ownerLabel(first, report, t), amount)));
  }
  for (const w of report.warnings) if (t.warnings[w]) lines.push(...wrapItems([fg(AMBER, '!'), ...t.warnings[w]!.split(' ')], ' ', width));
  lines.push('');

  // Who takes the time: one bar, and its legend in words.
  lines.push(`  ${bold(t.shareTitle)} ${dim(`(${formatMs(share.totalMs, lang)})`)}`);
  if (opts.color && share.segments.length) {
    const widths = share.segments.map(s => Math.max(1, Math.round((s.ms / share.totalMs) * BAR_CELLS)));
    lines.push(`  ${share.segments.map((s, i) => cells(s.color, widths[i]!)).join('')}`);
  }
  const legend = share.segments.map(s => {
    const name = s.id === 'pieces' ? t.shareApps : t.kind[s.id];
    return `${opts.color ? `${cells(s.color, 2)} ` : ''}${name} ${bold(formatPercent(s.percent, lang))}`;
  });
  lines.push(...wrapItems(legend, '   ', width));
  lines.push('');

  // Page numbers in columns, each with a plain rating.
  const m = report.metrics;
  const numbers: [string, string, Rating][] = [];
  if (m.performanceScore !== null) numbers.push([t.metrics.score, `${m.performanceScore}/100`, rateScore(m.performanceScore)]);
  if (m.lcp !== null) numbers.push([t.metrics.lcp, formatMs(m.lcp, lang), rateBelow(m.lcp, METRIC_LIMITS[report.formFactor].lcpMs)]);
  if (m.tbt !== null) numbers.push([t.metrics.tbt, formatMs(m.tbt, lang), rateBelow(m.tbt, METRIC_LIMITS[report.formFactor].tbtMs)]);
  numbers.push([t.metrics.transfer, formatKB(report.totals.transferBytes, lang), rateBelow(report.totals.transferBytes / 1024, METRIC_LIMITS[report.formFactor].transferKB)]);
  const labelWidth = Math.max(...numbers.map(([label]) => label.length));
  const valueWidth = Math.max(...numbers.map(([, value]) => value.length));
  for (const [label, value, rating] of numbers) {
    lines.push(`  ${label.padEnd(labelWidth)}  ${bold(value.padStart(valueWidth))}  ${fg(RATING_COLOR[rating], t.rating[rating])}`);
  }
  lines.push('');

  // Heaviest apps and tags, with their weight in words.
  const top = pieces.filter(p => p.mainThreadMs > 0 || p.transferBytes > 0).slice(0, 10);
  lines.push(`  ${bold(t.cli.topPieces)}`);
  if (!top.length) lines.push(`  ${dim(t.cli.nothing)}`);
  else {
    const label = (p: (typeof top)[number]) => ownerLabel(p, report, t);
    const weightWidth = Math.max(...Object.values(t.grade).map(g => g.length), t.cli.columns.weight.length);
    const nameWidth = Math.min(NAME_WIDTH, Math.max(...top.map(p => label(p).length), t.cli.columns.piece.length));
    const cols = t.cli.columns;
    lines.push(
      dim(`  ${cols.weight.padEnd(weightWidth)}  ${cols.piece.padEnd(nameWidth)}  ${cols.time.padStart(7)}  ${cols.data.padStart(8)}${report.impact ? `  ${cols.impact}` : ''}`),
    );
    for (const p of top) {
      const grade = p.grade ?? 'light';
      const full = label(p);
      const name = full.length > nameWidth ? `${full.slice(0, nameWidth - 1)}…` : full.padEnd(nameWidth);
      const impact = p.impact
        ? `  ${p.impact.withinNoise ? dim(`(${t.impactWithinNoise})`) : fg(GREEN, `-${formatMs(Math.max(0, p.impact.mainThreadMs), lang)}`)}`
        : report.impact
          ? `  ${dim('-')}`
          : '';
      lines.push(
        `  ${fg(GRADE_COLOR[grade], t.grade[grade].padEnd(weightWidth))}  ${name}  ${formatMs(p.mainThreadMs, lang).padStart(7)}  ${formatKB(p.transferBytes, lang).padStart(8)}${impact}`,
      );
    }
  }
  if (report.leftovers.length) {
    lines.push('');
    lines.push(`  ${fg(AMBER, '!')} ${t.cli.leftovers(report.leftovers.length)}`);
  }
  lines.push('');
  return lines.join('\n');
}

/** The text colours above, for other terminal outputs (`gambit compare`). */
export const TEXT_COLORS = {green: GREEN, amber: AMBER, red: RED} as const;
