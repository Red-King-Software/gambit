/**
 * The self-contained HTML report: one file, no external requests, fonts embedded.
 */
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {SYMBOL, THRESHOLDS, isPiece} from '../grade.js';
import {formatDate, formatKB, formatMs, strings, type Lang, type Strings} from '../i18n.js';
import {unwrapProxy} from '../attribute/classify.js';
import type {Evidence, Grade, Leftover, Piece, Report} from '../types.js';
import {KIND_COLORS, buildBoard, type LegendEntry} from './board.js';

const require = createRequire(import.meta.url);
const REPO_URL = 'https://github.com/Red-King-Software/gambit';
const URLS_PER_PIECE = 25;

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]!);
}
const h = escapeHtml;

function fontFace(weight: number): string {
  try {
    const file = require.resolve(`@fontsource/instrument-sans/files/instrument-sans-latin-${weight}-normal.woff2`);
    const data = readFileSync(file).toString('base64');
    return `@font-face{font-family:"Instrument Sans";font-style:normal;font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${data}) format("woff2")}`;
  } catch {
    return '';
  }
}

const CROWN = `<svg class="crown" viewBox="0 0 74 70" width="30" height="28" aria-hidden="true"><path fill="#C8102E" d="M0 70V0L21.07 36.49L24 70Z"/><path fill="#C8102E" d="M29 70L24.73 21.24L37 0L49.27 21.24L45 70Z"/><path fill="#C8102E" d="M74 70V0L52.93 36.49L50 70Z"/></svg>`;

const ICON: Record<string, string> = {
  good: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 8.2l2 2 4-4.2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  warn: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 2l6.5 11.5h-13z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6.5v3.5M8 11.6v.1" stroke="currentColor" stroke-width="1.6"/></svg>',
  bad: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="currentColor" stroke-width="1.6"/></svg>',
};

const VERDICT_TONE = {'good-position': 'good', check: 'warn', checkmate: 'bad'} as const;
const GRADE_TONE: Record<Grade, string> = {blunder: 'bad', mistake: 'bad', inaccuracy: 'warn', good: 'good'};

/** `https://a.com/x.js?shop=...` → `a.com/x.js` (the full URL stays in the title). */
function shortUrl(url: string): string {
  try {
    const u = new URL(unwrapProxy(url));
    return `${u.hostname}${u.pathname}`;
  } catch {
    return url;
  }
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Display name for any owner: apps and tags keep their name; the rest use the i18n label. */
export function ownerLabel(p: Pick<Piece, 'kind' | 'name'>, report: Pick<Report, 'facts'>, t: Strings): string {
  if (isPiece(p)) return localName(p.name, t);
  return t.ownerName(p.kind, report.facts.theme?.schemaName, report.facts.headless);
}

/** Names Gambit made up during attribution are stored in English; show them in the report language. */
function localName(name: string, t: Strings): string {
  let m: RegExpExecArray | null;
  if ((m = /^App pixel (\S+)$/.exec(name))) return t.names.appPixel(m[1]!);
  if ((m = /^Custom pixel (\S+)$/.exec(name))) return t.names.customPixel(m[1]!);
  if ((m = /^App extension (\S+)$/.exec(name))) return t.names.appExtension(m[1]!);
  if ((m = /^App proxy (\S+)$/.exec(name))) return t.names.appProxy(m[1]!);
  return name;
}

/** Strongest evidence first: the one shown in the row. */
const EVIDENCE_RANK: Evidence[] = ['app-block', 'extension', 'scripttag', 'web-pixel', 'app-proxy', 'third-party-web', 'name-match', 'initiator', 'host', 'theme-path', 'shopify', 'document'];
function mainEvidence(p: Pick<Piece, 'evidence'>): Evidence | undefined {
  return EVIDENCE_RANK.find(e => p.evidence.includes(e)) ?? p.evidence[0];
}

function swatchStyle(color: string): string {
  if (color === 'raised') return 'background:#c3d0e2;box-shadow:2px 2px 4px #a3aebfa6,-2px -2px 4px #fff';
  if (color === 'sunken') return 'background:#d3d8df;box-shadow:inset 1px 1px 2px #a3aebf99,inset -1px -1px 2px #ffffffcc';
  if (color === 'striped') return 'background:repeating-linear-gradient(45deg,#c8102e 0 3px,#f0c4cb 3px 6px)';
  return `background:${color}`;
}

function gradeChip(grade: Grade | undefined, t: Strings, compact = false): string {
  if (!grade) return '';
  const tone = GRADE_TONE[grade];
  const symbol = SYMBOL[grade];
  const label = t.grade[grade];
  const icon = tone === 'good' ? ICON.good : tone === 'warn' ? ICON.warn : ICON.bad;
  if (compact) {
    if (!symbol) return `<span class="grade grade-${grade}" title="${h(label)}">${icon}<span class="sr">${h(label)}</span></span>`;
    return `<span class="grade grade-${grade}"><b aria-hidden="true">${h(symbol)}</b>${h(label)}</span>`;
  }
  return `<span class="chip tone-${tone}">${icon}${h(label)}${symbol ? ` <b>${h(symbol)}</b>` : ''}</span>`;
}

function signed(value: number, format: (v: number) => string): string {
  const sign = value > 0 ? '−' : value < 0 ? '+' : '';
  return `${sign}${format(Math.abs(value))}`;
}

function impactCell(p: Piece, t: Strings, lang: Lang): string {
  if (!p.impact) return '<span class="muted">·</span>';
  const gain = p.impact.mainThreadMs;
  const text = gain > 0 ? signed(gain, v => formatMs(v, lang)) : `${signed(gain, v => formatMs(v, lang))}`;
  return `<span class="impact${p.impact.withinNoise ? ' noise' : ''}">${h(text)}${p.impact.withinNoise ? `<small>${h(t.impactWithinNoise)}</small>` : ''}</span>`;
}

function urlRows(p: Piece, t: Strings, lang: Lang): string {
  const rows = p.urls.slice(0, URLS_PER_PIECE).map(u => {
    const status = u.statusCode >= 400 ? `<span class="status bad">${u.statusCode}</span>` : u.statusCode ? `<span class="status">${u.statusCode}</span>` : '';
    return `<li><span class="u" title="${h(u.url)}">${h(u.url.replace(/^https?:\/\//, ''))}</span><span class="meta">${h(u.resourceType)} ${status} · ${h(formatKB(u.transferBytes, lang))}${u.mainThreadMs >= 1 ? ` · ${h(formatMs(u.mainThreadMs, lang))}` : ''} · <i>${h(t.evidence[u.evidence])}</i></span></li>`;
  });
  const more = p.urls.length > URLS_PER_PIECE ? `<li class="muted">${h(t.moreUrls(p.urls.length - URLS_PER_PIECE))}</li>` : '';
  return `<ul class="urls">${rows.join('')}${more}</ul>`;
}

function pieceRow(p: Piece, color: string | undefined, report: Report, t: Strings, lang: Lang): string {
  const lang_ = lang;
  const main = mainEvidence(p);
  const evidence = main ? h(t.evidence[main]) : '';
  const how = `<p class="how"><b>${h(t.table.how)}:</b> ${h(p.evidence.map(e => t.evidence[e]).join(', '))}</p>`;
  const swatch = color ? `<span class="sw" style="${swatchStyle(color)}"></span>` : '<span class="sw empty"></span>';
  const impact = report.impact ? `<span class="c-impact${p.impact ? '' : ' none'}" data-label="${h(t.table.impact)}">${impactCell(p, t, lang_)}</span>` : '';
  const patterns = p.impact ? `<p class="patterns"><code>${p.impact.patterns.map(h).join(' ')}</code></p>` : '';
  return `<details class="row" data-piece="${h(p.id)}">
<summary>
<span class="c-name">${swatch}<span><b>${h(ownerLabel(p, report, t))}</b><small>${h(t.kind[p.kind])}${evidence ? ` · ${evidence}` : ''}</small></span></span>
<span class="c-num" data-label="${h(t.table.squares)}">${p.squares}</span>
<span class="c-num" data-label="${h(t.table.mainThread)}">${h(formatMs(p.mainThreadMs, lang))}</span>
<span class="c-num" data-label="${h(t.table.transfer)}">${h(formatKB(p.transferBytes, lang))}</span>
<span class="c-num" data-label="${h(t.table.requests)}">${p.requests}</span>
<span class="c-grade" data-label="${h(t.table.grade)}">${gradeChip(p.grade, t, true)}</span>
${impact}
</summary>
<div class="detail">${how}${patterns}${urlRows(p, t, lang)}</div>
</details>`;
}

function leftoverCard(l: Leftover, report: Report, t: Strings): string {
  const names = l.pieceIds
    .map(id => report.pieces.find(p => p.id === id))
    .filter((p): p is Piece => Boolean(p))
    .map(p => ownerLabel(p, report, t))
    .join(', ');
  const copy = t.leftover[l.type];
  const urls = l.urls
    .slice(0, 12)
    .map(u => {
      const owner = report.pieces.find(p => p.id === u.pieceId);
      const label = l.type === 'scripttag' && owner ? `<b>${h(ownerLabel(owner, report, t))}</b>` : '';
      return `<li>${label}<span class="u" title="${h(u.url)}">${h(shortUrl(u.url))}</span>${u.statusCode && u.statusCode >= 400 ? ` <span class="status bad">${u.statusCode}</span>` : ''}</li>`;
    })
    .join('');
  return `<article class="card leftover"><h3>${ICON.warn}${h(copy.title(l, names))}</h3><p>${h(copy.body)}</p><ul class="urls">${urls}</ul></article>`;
}

export function renderHtml(report: Report): string {
  const lang = report.lang;
  const t = strings(lang);
  const board = buildBoard(report.pieces, p => ownerLabel(p, report, t), n => (lang === 'es' ? `Otras ${n} apps y etiquetas` : `${n} other apps and tags`));
  const colorOf = new Map<string, string>();
  for (const e of board.legend) if (e.piece) colorOf.set(e.piece.id, e.color);
  // Pieces folded into the striped "other apps and tags" squares keep that pattern in the tables.
  for (const p of report.pieces) if (isPiece(p) && p.squares > 0 && !colorOf.has(p.id)) colorOf.set(p.id, 'striped');
  const pieces = report.pieces.filter(isPiece);
  const main = pieces.filter(p => p.squares > 0 || (p.grade && p.grade !== 'good'));
  const minor = pieces.filter(p => !main.includes(p));
  const others = report.pieces.filter(p => !isPiece(p));
  const tone = VERDICT_TONE[report.verdict];
  const site = host(report.finalUrl);
  const m = report.metrics;
  const metric = (label: string, value: string) => `<div class="metric"><span>${h(label)}</span><b>${h(value)}</b></div>`;

  const squares = board.squares
    .map(
      (e: LegendEntry) =>
        `<span class="sq" data-owner="${h(e.id)}" style="${swatchStyle(e.color)}" title="${h(e.name)} · ${h(t.squares(e.squares))}"></span>`,
    )
    .join('');
  const empty = Math.max(0, 64 - board.squares.length);
  const emptySquares = '<span class="sq" style="background:var(--sunken)"></span>'.repeat(empty);

  const legend = board.legend
    .map(
      e => `<li data-owner="${h(e.id)}"${e.piece && isPiece(e.piece) ? '' : ' class="quiet"'}><span class="sw" style="${swatchStyle(e.color)}"></span><span class="lname">${h(e.name)}</span><span class="lsq">${e.squares}${e.piece?.grade && e.piece.grade !== 'good' ? ` <b class="sym sym-${e.piece.grade}">${h(SYMBOL[e.piece.grade])}<span>${h(t.grade[e.piece.grade])}</span></b>` : ''}</span></li>`,
    )
    .join('');

  const header = `<div class="thead"><span>${h(t.table.piece)}</span><span>${h(t.table.squares)}</span><span>${h(t.table.mainThread)}</span><span>${h(t.table.transfer)}</span><span>${h(t.table.requests)}</span><span>${h(t.table.grade)}</span>${report.impact ? `<span>${h(t.table.impact)}</span>` : ''}</div>`;

  const minorBlock = minor.length
    ? `<details class="more"><summary>${h(t.morePieces(minor.length))}</summary>${minor.map(p => pieceRow(p, colorOf.get(p.id), report, t, lang)).join('')}</details>`
    : '';

  const othersHeader = `<div class="thead"><span></span><span>${h(t.table.squares)}</span><span>${h(t.table.mainThread)}</span><span>${h(t.table.transfer)}</span><span>${h(t.table.requests)}</span></div>`;
  const othersRows = others
    .map(
      p => `<details class="row"><summary><span class="c-name"><span class="sw" style="${swatchStyle(colorOf.get(p.id) ?? KIND_COLORS[p.kind as keyof typeof KIND_COLORS] ?? '#e6e9ee')}"></span><span><b>${h(ownerLabel(p, report, t))}</b></span></span><span class="c-num" data-label="${h(t.table.squares)}">${p.squares}</span><span class="c-num" data-label="${h(t.table.mainThread)}">${h(formatMs(p.mainThreadMs, lang))}</span><span class="c-num" data-label="${h(t.table.transfer)}">${h(formatKB(p.transferBytes, lang))}</span><span class="c-num" data-label="${h(t.table.requests)}">${p.requests}</span></summary><div class="detail">${urlRows(p, t, lang)}</div></details>`,
    )
    .join('');

  const warnings = report.warnings
    .filter(w => t.warnings[w])
    .map(w => `<p class="notice">${ICON.warn}${h(t.warnings[w]!)}</p>`)
    .join('');

  const tested = pieces.filter(p => p.impact).sort((a, b) => b.impact!.mainThreadMs - a.impact!.mainThreadMs);
  const ms = (v: number | null) => (v === null ? '·' : signed(v, x => formatMs(x, lang)));
  const impactRows = tested
    .map(p => {
      const i = p.impact!;
      const score = i.scorePoints === null ? '·' : `${i.scorePoints >= 0 ? '+' : '−'}${Math.abs(Math.round(i.scorePoints))}`;
      return `<tr${i.withinNoise ? ' class="noise"' : ''}><th scope="row">${h(ownerLabel(p, report, t))}${i.withinNoise ? `<small>${h(t.impactWithinNoise)}</small>` : ''}</th><td>${h(ms(i.mainThreadMs))}</td><td>${h(ms(i.tbtMs))}</td><td>${h(ms(i.lcpMs))}</td><td>${h(score)}</td><td>${h(signed(i.transferBytes, x => formatKB(x, lang)))}</td></tr>`;
    })
    .join('');
  const impactTable = tested.length
    ? `<div class="iwrap"><table class="itable"><thead><tr><th scope="col">${h(t.table.piece)}</th><th scope="col">${h(t.impactColumns.mainThread)}</th><th scope="col">${h(t.impactColumns.tbt)}</th><th scope="col">${h(t.impactColumns.lcp)}</th><th scope="col">${h(t.impactColumns.score)}</th><th scope="col">${h(t.impactColumns.transfer)}</th></tr></thead><tbody>${impactRows}</tbody></table></div>`
    : '';
  const impactSection = report.impact
    ? `<section class="block"><h2>${h(t.impactTitle)}</h2><p class="lead">${h(t.impactIntro(report.impact.runs))}</p>${impactTable}<p class="notice">${ICON.warn}${h(t.impactNoise)}</p></section>`
    : `<section class="block"><h2>${h(t.impactTitle)}</h2><p class="muted">${h(t.impactNotRun)}</p></section>`;

  const leftovers = report.leftovers.length
    ? report.leftovers.map(l => leftoverCard(l, report, t)).join('')
    : `<p class="muted">${h(t.noLeftovers)}</p>`;

  const first = main.find(p => p.grade && p.grade !== 'good');
  const nextStep = first
    ? `<p class="next">${h(
        t.startWith(
          ownerLabel(first, report, t),
          first.gradeReason === 'transfer' ? t.amountBytes(formatKB(first.transferBytes, lang)) : t.amountTime(formatMs(first.mainThreadMs, lang)),
        ),
      )}</p>`
    : '';
  const thresholdLines = t.thresholds({
    inaccuracy: THRESHOLDS.mainThreadMs.inaccuracy,
    mistake: THRESHOLDS.mainThreadMs.mistake,
    blunder: THRESHOLDS.mainThreadMs.blunder,
    kbI: THRESHOLDS.transferKB.inaccuracy,
    kbM: THRESHOLDS.transferKB.mistake,
    kbB: THRESHOLDS.transferKB.blunder,
    check: THRESHOLDS.boardSquares.check,
    mate: THRESHOLDS.boardSquares.checkmate,
  });

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Gambit ${h(report.tool.version)}">
<title>Gambit · ${h(site)}</title>
<style>
${fontFace(400)}
${fontFace(500)}
${fontFace(600)}
:root{--surface:#e6e9ee;--sunken:#dde1e7;--ink:#0e0f12;--ink-2:#2b2e35;--ink-3:#565d69;--line:#c9cfd8;--red:#c8102e;--red-text:#a80d27;--good:#1a6b43;--warn:#8a5300;--bad:#b3261e;
--relief-1:3px 3px 6px #a3aebfa6,-3px -3px 6px #ffffff;--relief-3:10px 10px 22px #a3aebf99,-10px -10px 22px #ffffffe6;--sunk-2:inset 5px 5px 10px #a3aebf99,inset -5px -5px 10px #ffffffe6;color-scheme:light}
*{box-sizing:border-box}
html{background:var(--surface)}
body{margin:0;background:var(--surface);color:var(--ink-2);font:16px/1.55 "Instrument Sans",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--red-text)}a:hover{color:var(--red)}
a:focus-visible,summary:focus-visible,button:focus-visible{outline:2px solid var(--red);outline-offset:3px;border-radius:6px}
h1,h2,h3{color:var(--ink);font-weight:600;margin:0}
.wrap{max-width:1180px;margin:0 auto;padding:32px 24px 64px}
header.top{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:40px}
.brand{display:flex;align-items:center;gap:12px;text-decoration:none}
.brand span{font-weight:600;font-size:20px;letter-spacing:.24em;color:var(--ink)}
.eyebrow{margin:0;font-size:12px;font-weight:500;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-3)}
.hero{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:40px;align-items:start;margin-bottom:48px}
.hero h1{font-size:clamp(40px,7vw,64px);line-height:1;font-weight:500;letter-spacing:-.01em;margin:16px 0 12px}
.hero .site{font-size:18px;color:var(--ink);font-weight:500;word-break:break-all}
.lead{font-size:17px;max-width:60ch;margin:0 0 12px}
.chip{display:inline-flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;font-size:14px;font-weight:500;line-height:1}
.chip b{font-weight:600}
.tone-good{background:#d5eadd;color:var(--good)}.tone-warn{background:#f5e3c0;color:var(--warn)}.tone-bad{background:#f6d9d6;color:var(--bad)}
.verdict{font-size:15px;padding:10px 16px}
.metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.metric{padding:14px 16px;border-radius:14px;background:var(--surface);box-shadow:var(--relief-1);border:1px solid #f7f8fa;display:flex;flex-direction:column;gap:4px}
.metric span{font-size:12px;color:var(--ink-3);line-height:1.3}
.metric b{font-size:20px;font-weight:600;color:var(--ink)}
.card{padding:28px;border-radius:20px;background:var(--surface);border:1px solid #f7f8fa;box-shadow:var(--relief-3)}
.boardwrap{display:grid;grid-template-columns:auto minmax(0,1fr);gap:32px;align-items:start}
.board{padding:16px;border-radius:20px;background:var(--sunken);box-shadow:var(--sunk-2);display:grid;grid-template-columns:repeat(8,34px);gap:8px}
.sq{width:34px;height:34px;border-radius:8px;transition:opacity .15s ease,transform .15s ease}
.board.focus .sq{opacity:.18}.board.focus .sq.on{opacity:1;transform:scale(1.06)}
.legend{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.legend li{display:grid;grid-template-columns:14px minmax(0,1fr) auto;gap:12px;align-items:center;padding:9px 6px;border-bottom:1px solid var(--line);cursor:pointer;border-radius:6px}
.legend li:last-child{border-bottom:0}
.legend li:hover,.legend li.on{background:#dde1e7aa}
.legend .lname{font-weight:600;color:var(--ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.legend li.quiet .lname{font-weight:400;color:var(--ink-2)}
.legend .lsq{font-variant-numeric:tabular-nums;color:var(--ink);font-weight:500}
.sym{font-weight:700;margin-left:6px}.sym span{font-weight:500;margin-left:6px}.sym-blunder,.sym-mistake{color:var(--bad)}.sym-inaccuracy{color:var(--warn)}
.key{list-style:none;margin:16px 0 0;padding:0;display:grid;gap:3px;font-size:13px;color:var(--ink-3)}
.next{font-size:16px;font-weight:500;color:var(--ink);margin:0 0 14px;max-width:60ch}
.sw{display:inline-block;width:14px;height:14px;border-radius:4px;flex:none}.sw.empty{background:transparent}
.boardnote{font-size:13px;color:var(--ink-3);margin:16px 0 0;max-width:70ch}
.block{margin-top:56px}
.block h2{font-size:28px;font-weight:500;margin-bottom:8px}
.block>.lead{color:var(--ink-2)}
.muted{color:var(--ink-3)}
.table{margin-top:20px;border-radius:20px;background:var(--surface);box-shadow:var(--relief-3);border:1px solid #f7f8fa;overflow:hidden}
.thead,.row>summary{display:grid;grid-template-columns:minmax(0,3fr) repeat(4,minmax(0,.72fr)) minmax(0,1.15fr) var(--impact-col,0);gap:12px;align-items:center;padding:12px 20px}
.simple .thead,.simple .row>summary{grid-template-columns:minmax(0,3fr) repeat(4,minmax(0,.72fr))}
.has-impact .thead,.has-impact .row>summary{--impact-col:minmax(0,1fr)}
.thead{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);border-bottom:1px solid var(--line)}
.thead span:not(:first-child){text-align:right}
.row{border-bottom:1px solid var(--line)}.row:last-child{border-bottom:0}
.row>summary{cursor:pointer;list-style:none}.row>summary::-webkit-details-marker{display:none}
.row>summary:hover{background:#dde1e766}
.row[open]>summary{background:var(--sunken)}
.c-name{display:flex;gap:12px;align-items:flex-start;min-width:0}.c-name .sw{margin-top:5px}
.c-name b{display:block;color:var(--ink);overflow-wrap:anywhere}
.c-name small{display:block;font-size:12px;color:var(--ink-3);margin-top:2px}
.c-num,.c-grade,.c-impact{text-align:right;font-variant-numeric:tabular-nums}
.grade{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:34px;height:26px;padding:0 10px;border-radius:999px;font-weight:500;font-size:13px;white-space:nowrap}.grade b{font-weight:700}
.grade-blunder{background:#f6d9d6;color:var(--bad)}.grade-mistake{color:var(--bad);box-shadow:inset 0 0 0 1.5px #b3261e66}.grade-inaccuracy{color:var(--warn);box-shadow:inset 0 0 0 1.5px #8a530066}.grade-good{color:var(--good)}
.impact{display:inline-flex;flex-direction:column;align-items:flex-end;font-weight:600;color:var(--good)}.impact.noise{color:var(--ink-3);font-weight:500}.impact small{font-size:11px;font-weight:400}
.detail{padding:4px 20px 18px 46px;background:var(--sunken)}
.urls{list-style:none;margin:0;padding:0;font-size:13px}
.urls li{display:flex;flex-direction:column;padding:6px 0;border-bottom:1px dashed var(--line)}.urls li b{color:var(--ink);font-weight:600}.urls li:last-child{border-bottom:0}
.urls .u{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--ink);overflow-wrap:anywhere}
.urls .meta{color:var(--ink-3)}
.status{font-family:ui-monospace,Consolas,monospace}.status.bad{color:var(--bad);font-weight:600}
.how{font-size:13px;margin:10px 0 6px;color:var(--ink-2)}.how b{color:var(--ink);font-weight:600}
.patterns{font-size:13px;margin:8px 0 10px;color:var(--ink-2)}.patterns code{font-size:12px;color:var(--ink-3);overflow-wrap:anywhere}
.more>summary{padding:14px 20px;cursor:pointer;color:var(--red-text);font-weight:500;border-top:1px solid var(--line)}
.notice{display:flex;gap:10px;align-items:flex-start;padding:14px 16px;border-radius:14px;background:var(--sunken);box-shadow:var(--sunk-2);color:var(--warn);font-size:14px;margin:12px 0}.notice svg{flex:none;margin-top:3px}
.leftovers{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:20px;margin-top:20px;align-items:start}
.iwrap{margin:20px 0 4px;border-radius:20px;background:var(--surface);box-shadow:var(--relief-3);border:1px solid #f7f8fa;overflow-x:auto}
.itable{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:15px}
.itable th,.itable td{padding:12px 20px;text-align:right;border-bottom:1px solid var(--line);white-space:nowrap;color:var(--ink)}
.itable thead th{font-size:12px;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3)}
.itable th:first-child{text-align:left}.itable tbody th{font-weight:600;white-space:normal}
.itable td{font-weight:600;color:var(--good)}.itable .noise td{font-weight:500;color:var(--ink-3)}
.itable small{display:block;font-size:12px;font-weight:400;color:var(--ink-3)}
.itable tbody tr:last-child>*{border-bottom:0}
.leftover{padding:22px}.leftover h3{font-size:16px;display:flex;gap:8px;align-items:flex-start;color:var(--ink)}.leftover h3 svg{color:var(--warn);flex:none;margin-top:4px}
.leftover p{font-size:14px;margin:8px 0 12px}
.method{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:32px;margin-top:20px;align-items:start}
.method p,.method li{font-size:14px}
.method ul{padding-left:18px;margin:0}
footer{margin-top:64px;padding-top:24px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;font-size:13px;color:var(--ink-3)}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (max-width:900px){.hero,.method{grid-template-columns:1fr}.boardwrap{grid-template-columns:1fr}.metrics{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){.wrap{padding:20px 16px 48px}.board{grid-template-columns:repeat(8,minmax(0,1fr));gap:5px;padding:10px;width:100%}.sq{width:auto;height:auto;aspect-ratio:1}
.thead{display:none}.row>summary,.has-impact .row>summary,.simple .row>summary{grid-template-columns:repeat(3,minmax(0,1fr));row-gap:10px}
.c-num::before,.c-grade::before,.c-impact::before{content:attr(data-label);display:block;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--ink-3);margin-bottom:2px}
.c-impact .impact{align-items:flex-start}.c-impact.none{display:none}.itable{font-size:14px}.itable th,.itable td{padding:10px 14px}.c-name{grid-column:1/-1}.c-num,.c-grade,.c-impact{text-align:left}.detail{padding:4px 16px 16px}.card{padding:20px}}
@media (prefers-reduced-motion:reduce){.sq{transition:none}}
@media print{.card,.table,.metric{box-shadow:none;border:1px solid var(--line)}}
</style>
</head>
<body>
<div class="wrap">
<header class="top">
<a class="brand" href="${REPO_URL}">${CROWN}<span>GAMBIT</span></a>
<p class="eyebrow">${h(t.measured(formatDate(report.fetchTime, lang), report.tool.lighthouseVersion))} · ${h(t.mobile)}</p>
</header>

<section class="hero">
<div>
<p class="eyebrow">${h(t.reportFor)}</p>
<p class="site">${h(site)}</p>
<h1>${h(t.verdict[report.verdict])}</h1>
<p class="lead">${h(t.verdictLine[report.verdict])}</p>
${nextStep}
<span class="chip verdict tone-${tone}">${ICON[tone]}${h(t.boardSummary(board.piecesOnBoard, board.pieceSquares))}</span>
${warnings}
</div>
<div class="metrics">
${metric(t.metrics.score, m.performanceScore === null ? '·' : String(m.performanceScore))}
${metric(t.metrics.lcp, m.lcp === null ? '·' : formatMs(m.lcp, lang))}
${metric(t.metrics.tbt, m.tbt === null ? '·' : formatMs(m.tbt, lang))}
${metric(t.metrics.mainThread, formatMs(report.totals.mainThreadMs, lang))}
${metric(t.metrics.transfer, formatKB(report.totals.transferBytes, lang))}
${metric(t.metrics.requests, String(report.totals.requests))}
</div>
</section>

<section class="card">
<h2 style="font-size:30px;font-weight:500;margin:0 0 20px">${h(t.boardTitle)}</h2>
<div class="boardwrap">
<div class="board" id="board" role="img" aria-label="${h(t.boardSummary(board.piecesOnBoard, board.pieceSquares))}">${squares}${emptySquares}</div>
<div>
<ul class="legend" id="legend">${legend}</ul>
<ul class="key">${thresholdLines.slice(0, 3).map(l => `<li>${h(l)}</li>`).join('')}<li>${h(t.goodMoveKey)}</li></ul>
</div>
</div>
<p class="boardnote">${h(t.boardLegend)}</p>
</section>

<section class="block">
<h2>${h(t.piecesTitle)}</h2>
<p class="lead">${h(pieces.length ? t.piecesIntro : t.noPieces)}</p>
${pieces.length ? `<div class="table${report.impact ? ' has-impact' : ''}">${header}${main.map(p => pieceRow(p, colorOf.get(p.id), report, t, lang)).join('')}${minorBlock}</div>` : ''}
</section>

${impactSection}

<section class="block">
<h2>${h(t.leftoversTitle)}</h2>
<p class="lead">${h(t.leftoversIntro)}</p>
<div class="leftovers">${leftovers}</div>
</section>

<section class="block">
<h2>${h(t.otherTitle)}</h2>
<div class="table simple">${othersHeader}${othersRows}</div>
</section>

<section class="block">
<h2>${h(t.methodTitle)}</h2>
<div class="method">
<div>${t.method.map(p => `<p>${h(p)}</p>`).join('')}</div>
<div class="card"><h3>${h(t.thresholdsTitle)}</h3><ul>${thresholdLines.map(l => `<li>${h(l)}</li>`).join('')}</ul></div>
</div>
</section>

<footer>
<span>${h(t.disclaimer)}</span>
<span>${h(t.tagline)} ${h(t.madeBy)} <a href="${REPO_URL}">${h(REPO_URL.replace('https://', ''))}</a> · v${h(report.tool.version)}</span>
</footer>
</div>
<script>
(function(){
var board=document.getElementById('board'),legend=document.getElementById('legend');if(!board||!legend)return;
var active=null;
function show(id){active=id;board.classList.toggle('focus',!!id);
board.querySelectorAll('.sq').forEach(function(s){s.classList.toggle('on',s.getAttribute('data-owner')===id)});
legend.querySelectorAll('li').forEach(function(l){l.classList.toggle('on',l.getAttribute('data-owner')===id)})}
legend.querySelectorAll('li').forEach(function(li){var id=li.getAttribute('data-owner');li.tabIndex=0;li.setAttribute('role','button');
li.addEventListener('mouseenter',function(){show(id)});li.addEventListener('mouseleave',function(){show(null)});
li.addEventListener('click',function(){var row=document.querySelector('details[data-piece="'+id+'"]');if(row){var more=row.closest('details.more');if(more)more.open=true;row.open=true;row.scrollIntoView({behavior:'smooth',block:'center'})}});
li.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();li.click()}});
li.addEventListener('focus',function(){show(id)});li.addEventListener('blur',function(){show(null)})});
})();
</script>
</body>
</html>
`;
}
