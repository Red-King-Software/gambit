/**
 * Terminal output for `gambit compare`: the page numbers before and after, then the apps and
 * tags that stopped loading, the new ones and the biggest changes. Fits in 80 columns.
 */
import type {Comparison, NumberChange, PieceChange} from '../compare.js';
import {formatDate, formatKB, formatMs, strings, type Lang} from '../i18n.js';
import {logoLines} from './logo.js';
import {TEXT_COLORS} from './terminal.js';

export interface CompareTerminalOptions {
  color: boolean;
  lang: Lang;
}

const RESET = '\x1b[0m';
const NAME_WIDTH = 22;
const COL = 8;
/** How many apps and tags to list under "No longer loading" and "New"; the JSON has all. */
const MAX_LISTED = 10;
const MINUS = '−';
/** How many kept apps and tags to list under "Biggest changes". */
const TOP_CHANGES = 5;

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const fit = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join('')}…` : s);
const pad = (s: string, n: number) => s + ' '.repeat(Math.max(0, n - [...s].length));
const padStart = (s: string, n: number) => ' '.repeat(Math.max(0, n - [...s].length)) + s;
const signed = (value: number, format: (v: number) => string) => `${value < 0 ? MINUS : value > 0 ? '+' : ''}${format(Math.abs(value))}`;

export function renderCompareTerminal(c: Comparison, opts: CompareTerminalOptions): string {
  const {lang} = opts;
  const t = strings(lang);
  const tc = t.compare;
  const paint = (code: string, s: string) => (opts.color ? `\x1b[${code}m${s}${RESET}` : s);
  const bold = (s: string) => paint('1', s);
  const dim = (s: string) => paint('2', s);
  const fg = (hex: string, s: string) => {
    if (!opts.color) return s;
    const [r, g, b] = rgb(hex);
    return `\x1b[38;2;${r};${g};${b}m${s}${RESET}`;
  };
  const tone = {light: TEXT_COLORS.green, heavy: TEXT_COLORS.amber, 'too-heavy': TEXT_COLORS.red};
  const ms = (v: number) => formatMs(v, lang);
  const kb = (v: number) => formatKB(v, lang);

  const lines: string[] = [''];
  let host = c.after.url;
  try {
    host = new URL(c.after.url).hostname.replace(/^www\./, '') + new URL(c.after.url).pathname.replace(/\/$/, '');
  } catch {
    /* keep the URL */
  }
  lines.push(...logoLines({crown: s => fg('#c8102e', s), word: bold}, ['', dim(tc.title)], 80));
  lines.push('');
  const profile = c.before.formFactor === c.after.formFactor ? t.profile[c.after.formFactor] : `${t.profile[c.before.formFactor]} → ${t.profile[c.after.formFactor]}`;
  lines.push(`  ${bold(host)}  ${dim(`(${profile}, Lighthouse ${c.after.lighthouseVersion})`)}`);
  const dateWidth = Math.max([...tc.columns.before].length, [...tc.columns.after].length) + 1;
  lines.push(`  ${dim(`${pad(`${tc.columns.before}:`, dateWidth)} ${formatDate(c.before.fetchTime, lang)}`)}`);
  lines.push(`  ${dim(`${pad(`${tc.columns.after}:`, dateWidth)} ${formatDate(c.after.fetchTime, lang)}`)}`);
  for (const w of c.warnings) lines.push(`  ${fg(TEXT_COLORS.amber, '!')} ${tc.warnings[w]}`);
  lines.push('');
  lines.push(`  ${bold(fg(tone[c.before.verdict], t.verdict[c.before.verdict]))}  →  ${bold(fg(tone[c.after.verdict], t.verdict[c.after.verdict]))}`);
  lines.push('');

  // Page numbers. Lower is better for everything except the score.
  type Row = [label: string, n: NumberChange, format: (v: number) => string, change: (v: number) => string, higherIsBetter?: boolean];
  const rows: Row[] = [
    [t.metrics.score, c.page.score, v => `${Math.round(v)}/100`, v => tc.points(Math.round(v), signed(Math.round(v), String)), true],
    [t.metrics.lcp, c.page.lcp, ms, v => signed(v, ms)],
    [t.metrics.tbt, c.page.tbt, ms, v => signed(v, ms)],
    [t.metrics.transfer, c.page.transferBytes, kb, v => signed(v, kb)],
    [tc.processor, c.page.mainThreadMs, ms, v => signed(v, ms)],
    [tc.appsShare, c.page.appsPercent, v => `${Math.round(v)}%`, v => tc.points(Math.round(v), signed(Math.round(v), String))],
  ];
  const labelWidth = Math.max(...rows.map(r => [...r[0]].length));
  lines.push(`  ${' '.repeat(labelWidth)}  ${dim(padStart(tc.columns.before, COL))} ${dim(padStart(tc.columns.after, COL))} ${dim(padStart(tc.columns.change, COL + 2))}`);
  for (const [label, n, format, change, higherIsBetter] of rows) {
    const before = n.before === null ? '-' : format(n.before);
    const after = n.after === null ? '-' : format(n.after);
    let delta = '-';
    if (n.change !== null) {
      const text = padStart(change(n.change), COL + 2);
      const better = higherIsBetter ? n.change > 0 : n.change < 0;
      delta = n.change === 0 || n.withinNoise ? `${dim(text)} ${n.change === 0 ? '' : dim(`(${tc.withinNoise})`)}`.trimEnd() : fg(better ? TEXT_COLORS.green : TEXT_COLORS.red, text);
    }
    lines.push(`  ${pad(label, labelWidth)}  ${padStart(before, COL)} ${padStart(after, COL)} ${n.change === null ? padStart(delta, COL + 2) : delta}`);
  }

  const gone = c.pieces.filter(p => p.status === 'gone');
  const added = c.pieces.filter(p => p.status === 'new');
  const kept = c.pieces.filter(p => p.status === 'kept' && p.mainThreadMs !== 0).slice(0, TOP_CHANGES);
  const amounts = (s: PieceChange['before']) => `${padStart(ms(s!.mainThreadMs), COL)} ${padStart(kb(s!.transferBytes), COL)}`;

  const list = (title: string, items: PieceChange[], side: 'before' | 'after') => {
    if (!items.length) return;
    lines.push('', `  ${bold(title)}`);
    for (const p of items.slice(0, MAX_LISTED)) lines.push(`    ${pad(fit(p.name, NAME_WIDTH), NAME_WIDTH)}  ${amounts(p[side])}`);
    if (items.length > MAX_LISTED) lines.push(`    ${dim(tc.more(items.length - MAX_LISTED))}`);
  };
  list(tc.gone(gone.length), gone, 'before');
  list(tc.added(added.length), added, 'after');
  lines.push('', `  ${bold(tc.changed)}`);
  if (!kept.some(p => !p.withinNoise)) lines.push(`    ${dim(tc.nothingChanged)}`);
  for (const p of kept) {
    const change = padStart(signed(p.mainThreadMs, ms), COL);
    const shown = p.withinNoise ? `${dim(change)} ${dim(`(${tc.withinNoise})`)}` : fg(p.mainThreadMs < 0 ? TEXT_COLORS.green : TEXT_COLORS.red, change);
    lines.push(`    ${pad(fit(p.name, NAME_WIDTH), NAME_WIDTH)}  ${padStart(ms(p.before!.mainThreadMs), 7)} → ${pad(ms(p.after!.mainThreadMs), 7)} ${shown}`);
  }

  lines.push('');
  for (const line of wrap(tc.noise, 76)) lines.push(`  ${dim(line)}`);
  lines.push('');
  return lines.join('\n');
}

function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && [...`${line} ${word}`].length > width) {
      out.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) out.push(line);
  return out;
}
