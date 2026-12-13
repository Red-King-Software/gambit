/**
 * Terminal summary in sections, each under a title rule: the verdict for each device and where to
 * start, who takes the processor time, the page numbers rated in words, the heaviest apps and tags
 * with a bar for their processor time, what blocking each one would save (--impact), the possible
 * leftovers, and the theme and media (the first device only). With mobile and desktop, both side
 * by side. 80 columns unless told otherwise.
 *
 * With several pages, a map instead: the verdict of each page, then each app and tag with its
 * processor time on every page, coloured by its weight there, then the numbers of each page.
 *
 * At the end, the checks asked for: --fail-on and --budget, --theme-store and --app.
 */
import {isPiece} from '../grade.js';
import {formatKB, formatMs, formatPercent, formatScore, strings, type Lang, type Rating, type Strings} from '../i18n.js';
import {fileName, heaviestMedia} from '../media.js';
import {groupByPage, pageKind, pageTitles} from '../pages.js';
import {themeStoreNotes} from '../theme-store.js';
import {APP_PAGE_KINDS, appCheckNotes, appName} from '../app-check.js';
import type {BudgetFailure, FormFactor, Grade, Leftover, Piece, Report, Verdict} from '../types.js';
import {lcpSentence, mediaGroups, mediaOwner, ownerLabel} from './html.js';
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
const TOP_MEDIA = 3;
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

/** A section title: a short red rule, the title in bold, then a dim rule to `width`, with an optional note on the right. */
function ruler(p: Painter, width: number) {
  return (title: string, right = '') => {
    const head = `  ${p.fg(BRAND, '━━')} ${p.bold(title)} `;
    const tail = right ? ` ${p.dim(right)} ${p.dim('━━')}` : '';
    return head + p.dim('━'.repeat(Math.max(2, width - visible(head) - visible(tail)))) + tail;
  };
}

/** The possible leftovers of every report, each once, by name. */
function leftoverLines(reports: Report[], t: Strings, p: Painter, width: number): string[] {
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
  if (!leftovers.length) return [];
  const lines = ['', ruler(p, width)(t.leftoversTitle)];
  for (const text of leftovers.slice(0, MAX_LEFTOVERS)) lines.push(...wrapWords(text, width, `  ${p.fg(AMBER, '!')} `, '    '));
  if (leftovers.length > MAX_LEFTOVERS) lines.push(`    ${p.dim(t.cli.moreLeftovers(leftovers.length - MAX_LEFTOVERS))}`);
  return lines;
}

/** The theme and media of one report: files, time and data of each group, the LCP element and the heaviest files. */
function mediaLines(report: Report, t: Strings, p: Painter, width: number, note: string): string[] {
  const groups = mediaGroups(report, t);
  if (!groups.length) return [];
  const lang = report.lang;
  const lines = ['', ruler(p, width)(t.media.title, note)];
  const nameWidth = Math.max(...groups.map(([name]) => visible(name))) + 2;
  const filesWidth = Math.max(visible(t.media.files), ...groups.map(([, g]) => String(g.count).length)) + 2;
  const timeWidth = 10;
  const dataWidth = 10;
  lines.push(p.dim(`  ${' '.repeat(nameWidth)}${padStart(t.media.files, filesWidth)}${padStart(t.cli.columns.time, timeWidth)}${padStart(t.cli.columns.data, dataWidth)}`));
  for (const [name, g] of groups) {
    const time = g.mainThreadMs >= 1 ? formatMs(g.mainThreadMs, lang) : p.dim('-');
    const data = g.transferBytes > 0 ? formatKB(g.transferBytes, lang) : p.dim('-');
    lines.push(`  ${padEnd(name, nameWidth)}${padStart(String(g.count), filesWidth)}${padStart(time, timeWidth)}${padStart(data, dataWidth)}`);
  }
  const lcp = lcpSentence(report, t);
  if (lcp) lines.push('', ...wrapWords(lcp, width, `  ${p.fg(BRAND, '▌')} `, '    '));
  const top = heaviestMedia(report.themeAndMedia!, TOP_MEDIA);
  if (top.length) {
    lines.push('', p.dim(`  ${t.media.heaviest}`));
    const gradeWidth = Math.max(...Object.values(t.media.grade).map(visible)) + 1;
    const owners = top.map(f => mediaOwner(f, report, t) ?? '');
    // File name and owner share what the weight, time and data columns leave.
    const room = width - 2 - (2 + gradeWidth) - 1 - 2 * 9;
    const ownerWidth = Math.min(Math.max(...owners.map(visible)), Math.floor(room / 2));
    const fileWidth = Math.min(36, room - ownerWidth);
    for (const [i, f] of top.entries()) {
      const weight = p.fg(GRADE_COLOR[f.grade], `● ${padEnd(t.media.grade[f.grade], gradeWidth)}`);
      const time = f.mainThreadMs >= 1 ? p.bold(formatMs(f.mainThreadMs, lang)) : '';
      lines.push(`  ${weight}${fit(fileName(f.url), fileWidth)} ${p.dim(fit(owners[i]!, ownerWidth))}${padStart(time, 9)}${padStart(p.dim(formatKB(f.transferBytes, lang)), 9)}`.trimEnd());
    }
  }
  return lines;
}

/** The terminal summary for one profile, or for mobile and desktop side by side, or for several pages. */
/** Each report with where it was measured, when there are several: "Mobile", or "Product, mobile". */
function budgetItems(reports: Report[], t: Strings): {report: Report; where?: string}[] {
  const pages = groupByPage(reports);
  const ff = (r: Report): FormFactor => r.formFactor ?? 'mobile';
  if (pages.length > 1) {
    const titles = pageTitles(pages.map(g => ({kind: pageKind(g[0]!.url), url: g[0]!.url})), t);
    return pages.flatMap((group, i) => group.map(report => ({report, where: `${titles[i]}, ${t.profile[ff(report)]}`})));
  }
  const one = byProfile(reports);
  return one.map(report => ({report, ...(one.length > 1 ? {where: t.profileTitle[ff(report)]} : {})}));
}

/** A limit as typed: `1 s` and `1 MB` rather than `1.0 s` and `1.0 MB`. */
const roundLimit = (text: string) => text.replace(/[.,]0(?=\u00a0)/, '');

function failureText(f: BudgetFailure, report: Report, t: Strings): string {
  const lang = report.lang;
  const nameOf = (id: string, fallback: string) => {
    const piece = report.pieces.find(p => p.id === id);
    return piece ? ownerLabel(piece, report, t) : fallback;
  };
  if (f.type === 'grade') return t.budget.grade(nameOf(f.pieceId, f.name), t.grade[f.grade].toLowerCase(), formatMs(f.mainThreadMs, lang), formatKB(f.transferBytes, lang));
  const format = (n: number) => (f.type === 'time' ? formatMs(n, lang) : f.type === 'data' ? formatKB(n, lang) : formatPercent(n, lang));
  const text = t.budget.total[f.type](format(f.value), roundLimit(format(f.limit)));
  if (!f.heaviest) return text;
  const amount = f.type === 'data' ? formatKB(f.heaviest.value, lang) : formatMs(f.heaviest.value, lang);
  return `${text} ${t.budget.heaviest(nameOf(f.heaviest.pieceId, f.heaviest.name), amount)}`;
}

/** The --fail-on and --budget section: the limits, then what went over them, or that all is within. */
function budgetLines(reports: Report[], t: Strings, p: Painter, width: number): string[] {
  const items = budgetItems(reports, t).filter(i => i.report.budget);
  if (!items.length) return [];
  const lang = items[0]!.report.lang;
  const limits = items[0]!.report.budget!.limits;
  const parts = [
    limits.failOn ? t.budget.limits.failOn(t.grade[limits.failOn].toLowerCase()) : '',
    limits.timeMs !== undefined ? t.budget.limits.time(roundLimit(formatMs(limits.timeMs, lang))) : '',
    limits.dataBytes !== undefined ? t.budget.limits.data(roundLimit(formatKB(limits.dataBytes, lang))) : '',
    limits.sharePercent !== undefined ? t.budget.limits.share(formatPercent(limits.sharePercent, lang)) : '',
  ].filter(Boolean);
  const lines = ['', ruler(p, width)(t.budget.title, parts.join(' · '))];
  for (const {report, where} of items) {
    for (const f of report.budget!.failures) {
      const text = failureText(f, report, t);
      lines.push(...wrapWords(where ? `${where}: ${text}` : text, width, `  ${p.fg(RED, '✗')} `, '    '));
    }
  }
  if (items.every(i => i.report.budget!.passed)) lines.push(`  ${p.fg(GREEN, '✓')} ${t.budget.within}`);
  return lines;
}

/** The --theme-store section: the average of each device and its pages, then the notes. */
function themeStoreLines(reports: Report[], t: Strings, p: Painter, width: number): string[] {
  const check = reports.find(r => r.themeStore)?.themeStore;
  if (!check) return [];
  const lang = reports[0]!.lang;
  const lines = ['', ruler(p, width)(t.themeStore.title, t.themeStore.rule)];
  for (const d of check.devices) {
    if (d.average === null) continue;
    const scores = d.pages.map(x => t.themeStore.pageScore(t.pageKinds[x.kind], x.score === null ? '-' : formatScore(x.score, lang))).join(', ');
    const mark = d.passed ? p.fg(GREEN, '✓') : p.fg(RED, '✗');
    lines.push(...wrapWords(t.themeStore.device(t.profileTitle[d.formFactor], formatScore(d.average, lang), scores), width, `  ${mark} `, '    '));
  }
  const {warnings, notes} = themeStoreNotes(check, t);
  for (const w of warnings) lines.push(...wrapWords(w, width, `  ${p.fg(AMBER, '!')} `, '    '));
  for (const n of notes) lines.push(...wrapWords(n, width, '    ', '    ', p.dim));
  return lines;
}

/** The --app section: what the app does to the weighted mobile score, each page, then the notes. */
function appCheckLines(reports: Report[], t: Strings, p: Painter, width: number): string[] {
  const check = reports.find(r => r.builtForShopify)?.builtForShopify;
  if (!check) return [];
  const lang = reports[0]!.lang;
  const score = (v: number | null) => (v === null ? '-' : formatScore(v, lang));
  const lines = ['', ruler(p, width)(t.appCheck.title, t.appCheck.rule)];
  if (check.change !== null) {
    const name = appName(check, t);
    const text = check.change < 0 ? t.appCheck.lowers(name, formatScore(-check.change, lang), score(check.withoutApp), score(check.withApp)) : t.appCheck.doesNotLower(name, score(check.withoutApp), score(check.withApp));
    lines.push(...wrapWords(text, width, `  ${check.passed ? p.fg(GREEN, '✓') : p.fg(RED, '✗')} `, '    '));
    const pages = APP_PAGE_KINDS.flatMap(kind => check.pages.filter(x => x.kind === kind)).map(x => t.appCheck.pageScores(t.pageKinds[x.kind], score(x.withoutApp), score(x.withApp)));
    lines.push(...wrapWords(t.appCheck.pages(pages.join(', ')), width, '    ', '    '));
  }
  const {warnings, notes} = appCheckNotes(check, t);
  for (const w of warnings) lines.push(...wrapWords(w, width, `  ${p.fg(AMBER, '!')} `, '    '));
  for (const n of notes) lines.push(...wrapWords(n, width, '    ', '    ', p.dim));
  return lines;
}

/** Only the --app section, for the terminal when the JSON goes to stdout. */
export function renderAppCheck(input: Report | Report[], opts: TerminalOptions): string {
  const reports = Array.isArray(input) ? input : [input];
  if (!reports.length) return '';
  return appCheckLines(reports, strings(reports[0]!.lang), painter(opts.color), Math.max(60, opts.width ?? 80)).slice(1).join('\n');
}

/** Only the --theme-store section, for the terminal when the JSON goes to stdout. */
export function renderThemeStore(input: Report | Report[], opts: TerminalOptions): string {
  const reports = Array.isArray(input) ? input : [input];
  if (!reports.length) return '';
  return themeStoreLines(reports, strings(reports[0]!.lang), painter(opts.color), Math.max(60, opts.width ?? 80)).slice(1).join('\n');
}

/** Only the --fail-on and --budget section, for the terminal when the JSON goes to stdout. */
export function renderBudget(input: Report | Report[], opts: TerminalOptions): string {
  const reports = Array.isArray(input) ? input : [input];
  if (!reports.length) return '';
  return budgetLines(reports, strings(reports[0]!.lang), painter(opts.color), Math.max(60, opts.width ?? 80)).slice(1).join('\n');
}

export function renderTerminal(input: Report | Report[], opts: TerminalOptions): string {
  const pages = groupByPage(Array.isArray(input) ? input : [input]);
  if (pages.length > 1) return renderPages(pages, opts);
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
  const rule = ruler(p, width);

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

  // Possible leftovers, by name, then the theme and media of the first device.
  lines.push(...leftoverLines(reports, t, p, width));
  lines.push(...mediaLines(first, t, p, width, many ? t.cli.weightOn(t.profile[ff(first)]) : ''));
  lines.push(...budgetLines(reports, t, p, width), ...themeStoreLines(reports, t, p, width), ...appCheckLines(reports, t, p, width), '');
  return lines.join('\n');
}

const GRADE_MARK: Record<Grade, string> = {'very-heavy': '✗', heavy: '✗', 'a-bit-heavy': '!', light: '✓'};
const VERDICT_ORDER: Verdict[] = ['too-heavy', 'heavy', 'light'];
const RATING_ORDER: Rating[] = ['good', 'average', 'poor'];

/**
 * Several pages, the "map" layout: per device, the verdict of each page, each app and tag with
 * its processor time on every page (a colour chip for its weight there, or a mark without
 * colour), and the numbers with a row per page; the possible leftovers of every page at the end.
 */
function renderPages(pages: Report[][], opts: TerminalOptions): string {
  const all = pages.flat();
  const first = all[0]!;
  const lang = first.lang;
  const t = strings(lang);
  const width = Math.max(60, opts.width ?? 80);
  const p = painter(opts.color);
  const rule = ruler(p, width);
  const ff = (r: Report): FormFactor => r.formFactor ?? 'mobile';
  const titles = pageTitles(
    pages.map(g => ({kind: pageKind(g[0]!.url), url: g[0]!.url})),
    t,
  );
  const devices = (['mobile', 'desktop'] as const).filter(f => all.some(r => ff(r) === f));
  const several = devices.length > 1;

  const lines: string[] = [''];
  if (opts.logo !== false) {
    const side = [p.bold(hostOf(first.finalUrl)), p.dim(shortDate(first.fetchTime, lang)), p.dim(`${t.pages.count(pages.length)}, ${t.cli.profiles([...devices])}`)];
    lines.push(...logoLines({crown: s => p.fg(BRAND, s), word: p.bold}, side, width), '');
  }

  // Where to start: the heaviest app or tag that is not light, on any page.
  let start: {name: string; amount: string; where: string; ms: number} | undefined;
  for (const [i, group] of pages.entries()) {
    for (const r of group) {
      const piece = r.pieces.filter(isPiece).find(x => x.grade && x.grade !== 'light');
      if (!piece || (start && start.ms >= piece.mainThreadMs)) continue;
      const found = startWith(r, t)!;
      start = {...found, ms: piece.mainThreadMs, where: several ? `${titles[i]}, ${t.profile[ff(r)]}` : titles[i]!};
    }
  }
  const warnings = [...new Set(all.flatMap(r => r.warnings))];

  for (const [d, device] of devices.entries()) {
    const note = several ? t.profileTitle[device] : '';
    const rows = pages.flatMap((group, i) => {
      const report = group.find(r => ff(r) === device);
      return report ? [{title: titles[i]!, report, share: buildShare(report.pieces)}] : [];
    });
    if (d) lines.push('');

    // Verdict of each page: the mark on its colour and the share of processor time for apps.
    lines.push(rule(t.cli.pagesSections.verdict, note));
    const items = rows.map(({title, report, share}) => `${p.bold(title)} ${p.label(VERDICT_BACKGROUND[report.verdict], VERDICT_MARK[report.verdict])} ${p.bold(formatPercent(share.piecesPercent, lang))}`);
    lines.push(...wrapItems(items, '     ', width, '  '));
    const verdicts = VERDICT_ORDER.filter(v => rows.some(r => r.report.verdict === v));
    lines.push(...wrapItems(verdicts.map(v => p.dim(`${VERDICT_MARK[v]} ${t.verdict[v]}`)), '   ', width, '  '));
    lines.push(...wrapWords(t.cli.verdictNote, width, '  ', '  ', p.dim));
    if (!d) {
      if (start) lines.push('', ...wrapWords(t.pages.startWith(start.name, start.amount, start.where), width, `  ${p.fg(BRAND, '▌')} `, '    ', p.bold));
      for (const w of warnings) if (t.warnings[w]) lines.push(...wrapWords(t.warnings[w]!, width, `  ${p.fg(AMBER, '!')} `, '    '));
    }

    // The map: each app or tag, its time on each page and its weight there.
    lines.push('', rule(t.cli.pagesSections.map, t.cli.mapNote));
    const byId = rows.map(r => new Map(r.report.pieces.filter(isPiece).map(x => [x.id, x])));
    const pieceOf = (id: string) => byId.map(m => m.get(id)).find(Boolean)!;
    const reportOf = (id: string) => rows[byId.findIndex(m => m.has(id))]!.report;
    const maxOf = (id: string, key: 'mainThreadMs' | 'transferBytes') => Math.max(...byId.map(m => m.get(id)?.[key] ?? 0));
    const ids = [...new Set(rows.flatMap(r => r.report.pieces.filter(x => isPiece(x) && (x.mainThreadMs > 0 || x.transferBytes > 0)).map(x => x.id)))];
    ids.sort((a, b) => maxOf(b, 'mainThreadMs') - maxOf(a, 'mainThreadMs') || maxOf(b, 'transferBytes') - maxOf(a, 'transferBytes'));
    const top = ids.slice(0, TOP_PIECES);
    if (!top.length) lines.push(`  ${p.dim(t.cli.nothing)}`);
    else {
      const chip = (grade: Grade | undefined) => (!grade ? (opts.color ? '  ' : ' ') : opts.color ? p.cells(GRADE_COLOR[grade], 2) : p.fg(GRADE_COLOR[grade], GRADE_MARK[grade]));
      const chipWidth = opts.color ? 2 : 1;
      const cells = top.map(id => byId.map(m => m.get(id)));
      const timeWidth = Math.max(...cells.flat().map(x => (x ? visible(formatMs(x.mainThreadMs, lang)) : 1)));
      const colWidth = Math.max(chipWidth + 1 + timeWidth, ...rows.map(r => Math.min(14, visible(r.title)))) + 2;
      let dataWidth = 9;
      let nameWidth = width - 2 - colWidth * rows.length - dataWidth;
      if (nameWidth < 14) {
        dataWidth = 0;
        nameWidth = width - 2 - colWidth * rows.length;
      }
      nameWidth = Math.max(10, Math.min(30, nameWidth));
      lines.push(p.dim(`  ${' '.repeat(nameWidth)}${rows.map(r => padEnd(fit(r.title, colWidth - 2), colWidth)).join('')}${dataWidth ? padStart(t.cli.columns.data, dataWidth) : ''}`.trimEnd()));
      for (const [k, id] of top.entries()) {
        const row = cells[k]!.map(x => padEnd(x ? `${chip(x.grade)} ${formatMs(x.mainThreadMs, lang)}` : `${' '.repeat(chipWidth - 1)}${p.dim('·')}`, colWidth)).join('');
        const data = dataWidth ? padStart(p.dim(formatKB(maxOf(id, 'transferBytes'), lang)), dataWidth) : '';
        lines.push(`  ${fit(ownerLabel(pieceOf(id), reportOf(id), t), nameWidth - 1)} ${row}${data}`.trimEnd());
      }
      const grades: [Grade, string][] = [
        ['heavy', t.cli.mapLegend.heavy],
        ['a-bit-heavy', t.cli.mapLegend.aBitHeavy],
        ['light', t.cli.mapLegend.light],
      ];
      const legend = grades.map(([g, name]) => `${chip(g)} ${p.dim(name)}`);
      if (cells.some(list => list.some(x => !x))) legend.push(p.dim(`· ${t.cli.mapLegend.notLoaded}`));
      lines.push(...wrapItems(legend, '   ', width, '  '));
    }

    // The numbers of each page, a row each, with a mark for the rating.
    lines.push('', rule(t.cli.pagesSections.numbers, note));
    const numbers = rows.map(r => pageNumbers(r.report, t));
    const heads = [t.cli.numberColumns.score, t.cli.numberColumns.lcp, t.cli.numberColumns.tbt, t.cli.numberColumns.transfer];
    const leadWidth = Math.max(...rows.map(r => visible(r.title))) + 3;
    const widths = heads.map((head, c) => Math.max(visible(head), ...numbers.map(list => visible(list[c]![1]) + 2)) + 2);
    lines.push(p.dim(`  ${' '.repeat(leadWidth)}${heads.map((head, c) => padStart(head, widths[c]!)).join('')}`));
    for (const [i, row] of rows.entries()) {
      const values = numbers[i]!.map(([, value, rating], c) => padStart(`${p.bold(value)} ${rating ? p.fg(RATING_COLOR[rating], RATING_MARK[rating]) : ' '}`, widths[c]!));
      lines.push(`  ${p.bold(padEnd(row.title, leadWidth))}${values.join('')}`);
    }
    const ratings = RATING_ORDER.filter(r => numbers.some(list => list.some(([, , rating]) => rating === r)));
    lines.push(...wrapItems(ratings.map(r => `${p.fg(RATING_COLOR[r], RATING_MARK[r])} ${p.dim(t.rating[r])}`), '   ', width, '  '));

    // What blocking each app would save on each page, where --impact ran.
    if (rows.some(r => r.report.impact)) {
      const tested = top.concat(ids.filter(id => !top.includes(id))).filter(id => byId.some(m => m.get(id)?.impact));
      const gains = tested.map(id =>
        byId.map(m => {
          const i = m.get(id)?.impact;
          if (!i) return p.dim('-');
          return i.withinNoise ? p.dim(`(${t.impactWithinNoise})`) : p.fg(GREEN, `-${formatMs(Math.max(0, i.mainThreadMs), lang)}`);
        }),
      );
      const gainWidth = Math.max(...rows.map(r => visible(r.title)), ...gains.flat().map(visible)) + 2;
      const nameWidth = Math.max(10, Math.min(30, width - 2 - gainWidth * rows.length));
      lines.push('', rule(t.impactTitle, note));
      lines.push(p.dim(`  ${' '.repeat(nameWidth)}${rows.map(r => padStart(r.title, gainWidth)).join('')}`));
      for (const [k, id] of tested.entries()) {
        lines.push(`  ${fit(ownerLabel(pieceOf(id), reportOf(id), t), nameWidth - 1)} ${gains[k]!.map(g => padStart(g, gainWidth)).join('')}`);
      }
    }
  }

  lines.push(...leftoverLines(all, t, p, width), ...budgetLines(all, t, p, width), ...themeStoreLines(all, t, p, width), ...appCheckLines(all, t, p, width), '');
  return lines.join('\n');
}

/** The text colours above, for other terminal outputs (`gambit compare`). */
export const TEXT_COLORS = {green: GREEN, amber: AMBER, red: RED} as const;
