/**
 * Terminal summary in sections, each under a title rule: the verdict for each device and where to
 * start, who takes the processor time, the page numbers rated in words, the heaviest apps and tags
 * with a bar for their processor time, what blocking each one would save (--impact) and the
 * possible leftovers. With mobile and desktop, both side by side. 80 columns unless told otherwise.
 */
import {isPiece} from '../grade.js';
import {formatKB, formatMs, formatPercent, strings, type Lang, type Rating, type Strings} from '../i18n.js';
import type {FormFactor, Leftover, Piece, Report} from '../types.js';
import {ownerLabel} from './html.js';
import {logoLines} from './logo.js';
import {METRIC_LIMITS, buildShare, byProfile, rateBelow, rateScore, type Share} from './summary.js';

export interface TerminalOptions {
  color: boolean;
  /** Columns to fit in (default 80, at least 60). */
  width?: number;
  /**
   * The logo with the store, date and Lighthouse version on top (default true). The command line
   * leaves it out when it already drew the logo while measuring.
   */
  logo?: boolean;
}

const RESET = '\x1b[0m';
const TOP_PIECES = 10;
const MAX_LEFTOVERS = 6;
const BRAND = '#c8102e';
// Text colours chosen for at least 4:1 contrast on white and on the dark defaults of Windows
// Terminal and VS Code (#0c0c0c, #1e1e1e): the terminal background is unknown.
const GREEN = '#2a8e60';
const AMBER = '#a7730f';
const RED = '#de4851';
const GRADE_COLOR = {'very-heavy': RED, heavy: RED, 'a-bit-heavy': AMBER, light: GREEN} as const;
const RATING_COLOR: Record<Rating, string> = {good: GREEN, average: AMBER, poor: RED};
const RATING_MARK: Record<Rating, string> = {good: '✓', average: '!', poor: '✗'};
/** Verdict labels: white bold text on these, at least 5:1. */
const VERDICT_BACKGROUND = {light: '#237a52', heavy: '#8a5f0c', 'too-heavy': BRAND} as const;
const VERDICT_MARK = {light: '✓', heavy: '!', 'too-heavy': '✗'} as const;
const EIGHTHS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉'];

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
function wrapItems(items: string[], sep: string, width: number, indent: string): string[] {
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

/** A sentence over as many lines as it needs: `first` before the first line, `rest` before the others. */
function wrapWords(text: string, width: number, first: string, rest: string, style = (s: string) => s): string[] {
  const lines: string[] = [];
  let current = '';
  let lead = first;
  for (const word of text.split(' ')) {
    if (current && visible(lead) + visible(`${current} ${word}`) > width) {
      lines.push(lead + style(current));
      current = word;
      lead = rest;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) lines.push(lead + style(current));
  return lines;
}

function painter(color: boolean) {
  const c = (code: string, text: string) => (color ? `\x1b[${code}m${text}${RESET}` : text);
  const fgCode = (hex: string) => `\x1b[38;2;${rgb(hex).join(';')}m`;
  const bgCode = (hex: string) => `\x1b[48;2;${rgb(hex).join(';')}m`;
  return {
    bold: (s: string) => c('1', s),
    dim: (s: string) => c('2', s),
    fg: (hex: string, s: string) => (color ? `${fgCode(hex)}${s}${RESET}` : s),
    /** `n` cells filled with a colour; nothing without colour. */
    cells: (hex: string, n: number) => (color && n > 0 ? `${bgCode(hex)}${' '.repeat(n)}${RESET}` : ''),
    /** White bold text on a colour; the bare text without colour. */
    label: (hex: string, s: string) => (color ? `\x1b[1m${fgCode('#ffffff')}${bgCode(hex)} ${s} ${RESET}` : s),
  };
}
type Painter = ReturnType<typeof painter>;

/** A bar of `cells` columns filled to `fraction`, to an eighth of a column. */
function bar(fraction: number, cells: number): string {
  const eighths = Math.round(Math.min(1, Math.max(0, fraction)) * cells * 8);
  return '█'.repeat(Math.floor(eighths / 8)) + EIGHTHS[eighths % 8]!;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** "5 Dec 2026, 00:32": short enough for the side of the logo. */
function shortDate(iso: string, lang: Lang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'es' ? 'es-ES' : 'en-GB', {dateStyle: 'medium', timeStyle: 'short'});
}

/** The heaviest app or tag worth starting with, and how much it takes. */
function startWith(report: Report, t: Strings): {name: string; amount: string} | undefined {
  const first = report.pieces.filter(isPiece).find(p => p.grade && p.grade !== 'light');
  if (!first) return undefined;
  const amount = first.gradeReason === 'transfer' ? t.amountBytes(formatKB(first.transferBytes, report.lang)) : t.amountTime(formatMs(first.mainThreadMs, report.lang));
  return {name: ownerLabel(first, report, t), amount};
}

/** One bar split in the colours of the share, `cells` columns wide. */
function shareBar(share: Share, cells: number, p: Painter): string {
  const widths = share.segments.map(s => Math.max(1, Math.round((s.ms / share.totalMs) * cells)));
  const largest = widths.indexOf(Math.max(...widths));
  widths[largest] = Math.max(1, widths[largest]! + cells - widths.reduce((a, b) => a + b, 0));
  return share.segments.map((s, i) => p.cells(s.color, widths[i]!)).join('');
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
  const first = reports[0]!;
  const lang = first.lang;
  const t = strings(lang);
  const width = Math.max(60, opts.width ?? 80);
  const p = painter(opts.color);
  const ff = (r: Report): FormFactor => r.formFactor ?? 'mobile';
  const many = reports.length > 1;
  const titles = reports.map(r => t.profileTitle[ff(r)]);
  // Rows that start with the device name line up after this column; none with one device.
  const titleWidth = many ? Math.max(...titles.map(visible)) + 3 : 0;
  const lead = (i: number) => `  ${many ? padEnd(titles[i]!, titleWidth) : ''}`;
  const rule = (title: string, right = '') => {
    const head = `  ${p.fg(BRAND, '━━')} ${p.bold(title)} `;
    const tail = right ? ` ${p.dim(right)} ${p.dim('━━')}` : '';
    return head + p.dim('━'.repeat(Math.max(2, width - visible(head) - visible(tail)))) + tail;
  };

  const lines: string[] = [''];
  if (opts.logo !== false) {
    const version = `Lighthouse ${first.tool.lighthouseVersion}`;
    const side = [p.bold(hostOf(first.finalUrl)), p.dim(shortDate(first.fetchTime, lang)), p.dim(many ? version : `${t.profile[ff(first)]}, ${version}`)];
    lines.push(...logoLines({crown: s => p.fg(BRAND, s), word: p.bold}, side, width), '');
  }

  // Verdict for each device, then where to start.
  lines.push(rule(t.cli.sections.verdict));
  const shares = reports.map(r => buildShare(r.pieces));
  const labels = reports.map(r => p.label(VERDICT_BACKGROUND[r.verdict], `${VERDICT_MARK[r.verdict]} ${t.verdict[r.verdict]}`));
  const labelWidth = Math.max(...labels.map(visible));
  for (const [i, r] of reports.entries()) {
    const head = `${p.bold(lead(i))}${padEnd(labels[i]!, labelWidth)}  `;
    const share = t.cli.appsShare(p.bold(formatPercent(shares[i]!.piecesPercent, r.lang)));
    if (visible(head + share) <= width) lines.push(head + share);
    else lines.push(head.trimEnd(), ...wrapWords(share, width, ' '.repeat(visible(lead(i))), ' '.repeat(visible(lead(i)))));
  }
  const withStart = reports.find(r => startWith(r, t));
  if (withStart) {
    const start = startWith(withStart, t)!;
    const text = many ? t.cli.startWithOn(start.name, start.amount, t.profile[ff(withStart)]) : t.startWith(start.name, start.amount);
    lines.push('', ...wrapWords(text, width, `  ${p.fg(BRAND, '▌')} `, '    ', p.bold));
  }
  const warnings = [...new Set(reports.flatMap(r => r.warnings))];
  for (const w of warnings) if (t.warnings[w]) lines.push(...wrapWords(t.warnings[w]!, width, `  ${p.fg(AMBER, '!')} `, '    '));

  // Who takes the time: a bar per device (with colour) and its legend in words.
  lines.push('', rule(t.shareTitle));
  for (const [i, share] of shares.entries()) {
    const total = p.dim(formatMs(share.totalMs, lang));
    const indent = ' '.repeat(visible(lead(i)));
    if (opts.color && share.segments.length) {
      const cells = width - visible(lead(i)) - 2 - Math.max(7, visible(total));
      lines.push(`${p.bold(lead(i))}${shareBar(share, cells, p)}  ${total}`);
    } else {
      lines.push(`${p.bold(lead(i))}${total}`);
    }
    const legend = share.segments.map(s => {
      const name = s.id === 'pieces' ? t.shareApps : t.kind[s.id];
      // A square in the colour of its part of the bar (a swatch, not text to read).
      return `${opts.color ? `${p.fg(s.color, '■')} ` : ''}${name} ${p.bold(formatPercent(s.percent, lang))}`;
    });
    lines.push(...wrapItems(legend, '   ', width, indent || '  '));
  }

  // Page numbers: value, mark and rating for each device; a gauge for the speed score.
  lines.push('', rule(t.cli.sections.numbers));
  const numbers = reports.map(r => pageNumbers(r, t));
  const rows = numbers[0]!.map((_, row) => row).filter(row => numbers.some(list => list[row]![2] !== null));
  const metricWidth = Math.max(...rows.map(row => visible(numbers[0]![row]![0]))) + 2;
  const valueWidth = Math.max(...numbers.flat().map(([, value]) => visible(value)));
  const ratingWidth = Math.max(...Object.values(t.rating).map(visible));
  const cellWidth = Math.min(32, Math.floor((width - 2 - metricWidth) / reports.length));
  const room = cellWidth - (1 + valueWidth + 3 + ratingWidth) - 1;
  const gaugeCells = room >= 5 ? Math.min(10, room) : 0;
  if (many) lines.push(p.dim(`  ${' '.repeat(metricWidth)}${titles.map(x => padEnd(x, cellWidth)).join('')}`.trimEnd()));
  for (const row of rows) {
    const cells = numbers.map((list, i) => {
      const [, value, rating] = list[row]!;
      const score = reports[i]!.metrics.performanceScore;
      const filled = row === 0 && score !== null ? Math.round((score / 100) * gaugeCells) : 0;
      const gauge = row === 0 && score !== null && gaugeCells ? `${p.fg(RATING_COLOR[rating!], '━'.repeat(filled))}${opts.color ? p.dim('━'.repeat(gaugeCells - filled)) : '─'.repeat(gaugeCells - filled)}` : ' '.repeat(gaugeCells);
      const rated = rating ? p.fg(RATING_COLOR[rating], `${RATING_MARK[rating]} ${t.rating[rating]}`) : '';
      return padEnd(`${gauge}${gaugeCells ? ' ' : ''}${p.bold(padStart(value, valueWidth))} ${rated}`, cellWidth);
    });
    lines.push(`  ${padEnd(numbers[0]![row]![0], metricWidth)}${cells.join('')}`.trimEnd());
  }

  // Heaviest apps and tags: weight and bar from the first device, time in each one, data.
  const byId = reports.map(r => new Map(r.pieces.filter(isPiece).map(x => [x.id, x])));
  const timeOf = (i: number, id: string) => byId[i]?.get(id)?.mainThreadMs ?? 0;
  const any = (id: string) => byId.map(m => m.get(id)).find(Boolean)!;
  const owner = (id: string) => byId.findIndex(m => m.has(id));
  const name = (id: string) => ownerLabel(any(id), reports[owner(id)]!, t);
  const ids = [...new Set(reports.flatMap(r => r.pieces.filter(x => isPiece(x) && (x.mainThreadMs > 0 || x.transferBytes > 0)).map(x => x.id)))];
  ids.sort((a, b) => timeOf(0, b) - timeOf(0, a) || timeOf(1, b) - timeOf(1, a) || any(b).transferBytes - any(a).transferBytes);
  const top = ids.slice(0, TOP_PIECES);
  lines.push('', rule(t.cli.topPieces, many ? t.cli.weightOn(t.profile[ff(first)]) : ''));
  if (!top.length) lines.push(`  ${p.dim(t.cli.nothing)}`);
  else {
    const gradeWidth = Math.max(...Object.values(t.grade).map(visible)) + 1;
    const timeWidth = 8;
    const otherWidth = many ? Math.max(7, visible(titles[1]!)) + 1 : 0;
    const dataWidth = 8;
    const fixed = 2 + 2 + gradeWidth + 1 + timeWidth + otherWidth + dataWidth;
    const nameWidth = Math.min(24, Math.max(...top.map(id => visible(name(id)))), width - fixed - 8);
    const barCells = width - fixed - nameWidth;
    const max = Math.max(...top.map(id => timeOf(0, id)));
    const heading = many ? titles[0]! : t.cli.columns.time;
    lines.push(p.dim(`  ${' '.repeat(2 + gradeWidth + nameWidth + 1)}${padEnd(heading, barCells + timeWidth)}${many ? padStart(titles[1]!, otherWidth) : ''}${padStart(t.cli.columns.data, dataWidth)}`));
    for (const id of top) {
      const main = byId[0]!.get(id);
      const grade = main?.grade;
      const color = grade ? GRADE_COLOR[grade] : undefined;
      const weight = grade ? p.fg(color!, `● ${padEnd(t.grade[grade], gradeWidth)}`) : p.dim(padEnd('-', 2 + gradeWidth));
      const drawn = main && max > 0 ? bar(main.mainThreadMs / max, barCells) : '';
      const time = main ? p.bold(formatMs(main.mainThreadMs, lang)) : p.dim('-');
      const other = many ? padStart(byId[1]!.has(id) ? formatMs(timeOf(1, id), lang) : p.dim('-'), otherWidth) : '';
      lines.push(`  ${weight}${fit(name(id), nameWidth)} ${color ? p.fg(color, padEnd(drawn, barCells)) : padEnd(drawn, barCells)}${padStart(time, timeWidth)}${other}${padStart(p.dim(formatKB(any(id).transferBytes, lang)), dataWidth)}`);
    }
  }

  // What blocking each app would save, on each device where --impact ran.
  if (reports.some(r => r.impact)) {
    const tested = top.filter(id => byId.some(m => m.get(id)?.impact)).concat(ids.filter(id => !top.includes(id) && byId.some(m => m.get(id)?.impact)));
    const gainWidth = Math.max(...titles.map(visible), visible(`(${t.impactWithinNoise})`)) + 2;
    const nameWidth = Math.min(28, width - 2 - gainWidth * reports.length);
    lines.push('', rule(t.impactTitle));
    if (many) lines.push(p.dim(`  ${' '.repeat(nameWidth)}${titles.map(x => padStart(x, gainWidth)).join('')}`));
    for (const id of tested) {
      const gains = byId.map(m => {
        const piece: Piece | undefined = m.get(id);
        const i = piece?.impact;
        if (!i) return padStart(p.dim('-'), gainWidth);
        return padStart(i.withinNoise ? p.dim(`(${t.impactWithinNoise})`) : p.fg(GREEN, `-${formatMs(Math.max(0, i.mainThreadMs), lang)}`), gainWidth);
      });
      lines.push(`  ${fit(name(id), nameWidth)}${gains.join('')}`);
    }
  }

  // Possible leftovers, by name.
  const seen = new Set<string>();
  const leftovers: string[] = [];
  for (const r of reports) {
    for (const l of r.leftovers) {
      if (seen.has(leftoverKey(l))) continue;
      seen.add(leftoverKey(l));
      const names = l.pieceIds
        .map(id => r.pieces.find(x => x.id === id))
        .filter((x): x is Piece => Boolean(x))
        .map(x => ownerLabel(x, r, t))
        .join(', ');
      leftovers.push(t.leftover[l.type].title(l, names));
    }
  }
  if (leftovers.length) {
    lines.push('', rule(t.leftoversTitle));
    for (const text of leftovers.slice(0, MAX_LEFTOVERS)) lines.push(...wrapWords(text, width, `  ${p.fg(AMBER, '!')} `, '    '));
    if (leftovers.length > MAX_LEFTOVERS) lines.push(`    ${p.dim(t.cli.moreLeftovers(leftovers.length - MAX_LEFTOVERS))}`);
  }
  lines.push('');
  return lines.join('\n');
}

/** The text colours above, for other terminal outputs (`gambit compare`). */
export const TEXT_COLORS = {green: GREEN, amber: AMBER, red: RED} as const;
