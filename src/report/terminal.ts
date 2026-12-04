/**
 * Terminal summary: verdict, a small coloured board, the heaviest pieces and where the reports are.
 */
import {SYMBOL, isPiece} from '../grade.js';
import {formatKB, formatMs, strings} from '../i18n.js';
import type {Grade, Report} from '../types.js';
import {buildBoard} from './board.js';
import {ownerLabel} from './html.js';

export interface TerminalOptions {
  color: boolean;
  width?: number;
}

const RESET = '\x1b[0m';
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const MARKED: Grade[] = ['blunder', 'mistake', 'inaccuracy'];
const markColor = (grade: Grade | undefined) => (grade === 'inaccuracy' ? '#c98a12' : '#e0525a');

export function useColor(stream: NodeJS.WriteStream): boolean {
  if ('NO_COLOR' in process.env) return false;
  if (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0') return true;
  return Boolean(stream.isTTY);
}

export function renderTerminal(report: Report, opts: TerminalOptions): string {
  const t = strings(report.lang);
  const lang = report.lang;
  const c = (code: string, text: string) => (opts.color ? `\x1b[${code}m${text}${RESET}` : text);
  const bold = (s: string) => c('1', s);
  const dim = (s: string) => c('2', s);
  const fg = (hex: string, s: string) => {
    if (!opts.color) return s;
    const [r, g, b] = rgb(hex);
    return `\x1b[38;2;${r};${g};${b}m${s}${RESET}`;
  };
  const square = (color: string) => {
    if (!opts.color) return '';
    // Terminal greys must read on light and dark backgrounds alike (no shadows to lean on here).
    const hex = color === 'raised' ? '#a9b8cc' : color === 'sunken' ? '#d5dae1' : color === 'striped' ? '#e07a8b' : color;
    const [r, g, b] = rgb(hex);
    return `\x1b[48;2;${r};${g};${b}m  ${RESET}`;
  };

  const board = buildBoard(report.pieces, p => ownerLabel(p, report, t), t.otherPieces);
  // A chess mark never stands alone: one line says what each one means.
  const marked = report.pieces.some(p => isPiece(p) && p.grade && p.grade !== 'good');
  const key = marked
    ? `  ${[...MARKED.map(g => `${fg(markColor(g), SYMBOL[g])} ${dim(t.grade[g])}`), dim(t.cli.noMark)].join(dim(' · '))}`
    : '';
  const tone = {'good-position': '#1a6b43', check: '#c98a12', checkmate: '#e0525a'}[report.verdict];
  const lines: string[] = [];
  let host = report.finalUrl;
  try {
    host = new URL(report.finalUrl).hostname.replace(/^www\./, '');
  } catch {
    /* keep */
  }

  lines.push('');
  lines.push(`  ${fg('#c8102e', '▲▲▲')} ${bold('G A M B I T')}  ${dim(t.tagline)}`);
  lines.push('');
  lines.push(`  ${bold(host)} ${dim(`· ${t.mobile} · Lighthouse ${report.tool.lighthouseVersion}`)}`);
  lines.push(`  ${bold(fg(tone, t.verdict[report.verdict]))}: ${t.boardSummary(board.piecesOnBoard, board.pieceSquares)}`);
  for (const w of report.warnings) if (t.warnings[w]) lines.push(`  ${fg('#c98a12', '!')} ${t.warnings[w]}`);
  lines.push('');

  if (opts.color) {
    const cells = [...board.squares.map(s => s.color)];
    while (cells.length < 64) cells.push('sunken');
    const legend = board.legend.slice(0, 8);
    for (let row = 0; row < 8; row++) {
      const squares = cells.slice(row * 8, row * 8 + 8).map(square).join('');
      const e = legend[row];
      const label = e
        ? `  ${square(e.color)} ${e.name.length > 34 ? `${e.name.slice(0, 33)}…` : e.name} ${dim(String(e.squares))}${e.piece?.grade && SYMBOL[e.piece.grade] ? ` ${fg(markColor(e.piece.grade), SYMBOL[e.piece.grade])}` : ''}`
        : '';
      lines.push(`  ${squares}${label}`);
    }
    // The grey squares: theme, page, Shopify, store content and the browser.
    const rest = board.legend.filter(e => e.piece && !isPiece(e.piece) && e.squares > 0);
    if (rest.length) {
      lines.push('');
      lines.push(`  ${rest.map(e => `${square(e.color)} ${t.kind[e.piece!.kind]} ${dim(String(e.squares))}`).join('   ')}`);
    }
    if (key) {
      lines.push('');
      lines.push(key);
    }
    lines.push('');
  }

  const m = report.metrics;
  const parts = [
    m.performanceScore !== null ? `${t.metrics.score} ${bold(String(m.performanceScore))}` : '',
    m.lcp !== null ? `LCP ${bold(formatMs(m.lcp, lang))}` : '',
    m.tbt !== null ? `TBT ${bold(formatMs(m.tbt, lang))}` : '',
    `${t.metrics.mainThread} ${bold(formatMs(report.totals.mainThreadMs, lang))}`,
    `${bold(formatKB(report.totals.transferBytes, lang))}`,
    `${bold(String(report.totals.requests))} ${t.metrics.requests.toLowerCase()}`,
  ].filter(Boolean);
  lines.push(`  ${parts.join(dim(' · '))}`);
  lines.push('');

  const pieces = report.pieces.filter(isPiece).filter(p => p.mainThreadMs > 0 || p.transferBytes > 0).slice(0, 10);
  lines.push(`  ${bold(t.cli.topPieces)}`);
  if (!pieces.length) lines.push(`  ${dim(t.cli.nothing)}`);
  const label = (p: (typeof pieces)[number]) => ownerLabel(p, report, t);
  const nameWidth = Math.min(36, Math.max(...pieces.map(p => label(p).length), 10));
  for (const p of pieces) {
    const sym = p.grade ? SYMBOL[p.grade] : '';
    const full = label(p);
    const name = full.length > nameWidth ? `${full.slice(0, nameWidth - 1)}…` : full.padEnd(nameWidth);
    const impact = p.impact
      ? `  ${p.impact.withinNoise ? dim(`(${t.impactWithinNoise})`) : fg('#2f9e6a', `-${formatMs(Math.max(0, p.impact.mainThreadMs), lang)}`)}`
      : '';
    lines.push(
      `  ${fg(markColor(p.grade), sym.padEnd(3))}${name}  ${String(p.squares).padStart(2)} ${dim(t.cli.squaresShort)}  ${formatMs(p.mainThreadMs, lang).padStart(8)}  ${formatKB(p.transferBytes, lang).padStart(8)}${impact}`,
    );
  }
  // Without colour there is no board, so the key goes under the list.
  if (key && !opts.color) {
    lines.push('');
    lines.push(key);
  }
  if (report.leftovers.length) {
    lines.push('');
    lines.push(`  ${fg('#c98a12', '!')} ${t.cli.leftovers(report.leftovers.length)}`);
  }
  lines.push('');
  return lines.join('\n');
}
