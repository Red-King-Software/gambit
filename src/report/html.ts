/**
 * The self-contained HTML report: one file, no external requests, fonts embedded.
 *
 * Written for store owners: every rating is a word, every number has a plain label, and the
 * technical names (LCP, TBT, main thread) are explained in a glossary at the end. Red King
 * look (light surfaces, Rojo Rey, Instrument Sans, the crown) with borders as well as shadows,
 * AA contrast, real tables and keyboard-friendly controls.
 */
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {isPiece} from '../grade.js';
import {formatDate, formatKB, formatMs, formatPercent, strings, type Lang, type Rating, type Strings} from '../i18n.js';
import {unwrapProxy} from '../attribute/classify.js';
import type {Evidence, Grade, Leftover, Piece, Report} from '../types.js';
import {METRIC_LIMITS, buildShare, glossaryNumbers, rateBelow, rateScore} from './summary.js';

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

const CROWN = `<svg class="crown" viewBox="0 0 74 70" width="28" height="26" aria-hidden="true"><path fill="#C8102E" d="M0 70V0L21.07 36.49L24 70Z"/><path fill="#C8102E" d="M29 70L24.73 21.24L37 0L49.27 21.24L45 70Z"/><path fill="#C8102E" d="M74 70V0L52.93 36.49L50 70Z"/></svg>`;

const ICON = {
  good: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 8.2l2 2 4-4.2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  warn: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 2l6.5 11.5h-13z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6.5v3.5M8 11.6v.1" stroke="currentColor" stroke-width="1.6"/></svg>',
  bad: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="currentColor" stroke-width="1.6"/></svg>',
} as const;

const VERDICT_TONE = {'good-position': 'good', check: 'warn', checkmate: 'bad'} as const;
const RATING_TONE: Record<Rating, keyof typeof ICON> = {good: 'good', average: 'warn', poor: 'bad'};
/** How many of the three meter steps each weight fills. */
const LEVEL: Record<Grade, number> = {blunder: 3, mistake: 2, inaccuracy: 1, good: 0};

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

/** Strongest evidence first: the one shown under the name. */
const EVIDENCE_RANK: Evidence[] = ['app-block', 'extension', 'scripttag', 'web-pixel', 'app-proxy', 'third-party-web', 'name-match', 'initiator', 'host', 'theme-path', 'shopify', 'document'];
function mainEvidence(p: Pick<Piece, 'evidence'>): Evidence | undefined {
  return EVIDENCE_RANK.find(e => p.evidence.includes(e)) ?? p.evidence[0];
}

/** The weight of an app or tag: always a word, plus a three-step meter for scanning. */
export function weightBadge(grade: Grade | undefined, t: Strings): string {
  if (!grade) return '';
  const steps = [1, 2, 3].map(i => `<i${i <= LEVEL[grade] ? ' class="on"' : ''}></i>`).join('');
  return `<span class="weight w-${grade}"><span class="meter" aria-hidden="true">${steps}</span>${h(t.grade[grade])}</span>`;
}

function signed(value: number, format: (v: number) => string): string {
  const sign = value > 0 ? '−' : value < 0 ? '+' : '';
  return `${sign}${format(Math.abs(value))}`;
}

function urlList(p: Piece, t: Strings, lang: Lang): string {
  const rows = p.urls.slice(0, URLS_PER_PIECE).map(u => {
    const status = u.statusCode >= 400 ? ` <span class="status bad">${u.statusCode}</span>` : '';
    return `<li><span class="u" title="${h(u.url)}">${h(u.url.replace(/^https?:\/\//, ''))}</span><span class="meta">${h(u.resourceType)}${status} · ${h(formatKB(u.transferBytes, lang))}${u.mainThreadMs >= 1 ? ` · ${h(formatMs(u.mainThreadMs, lang))}` : ''} · ${h(t.evidence[u.evidence])}</span></li>`;
  });
  const more = p.urls.length > URLS_PER_PIECE ? `<li class="muted">${h(t.moreUrls(p.urls.length - URLS_PER_PIECE))}</li>` : '';
  return `<ul class="urls">${rows.join('')}${more}</ul>`;
}

interface Ctx {
  report: Report;
  t: Strings;
  lang: Lang;
  /** Longest processor time among apps and tags, for the bars. */
  maxMs: number;
  /** Next id for a files row. */
  next: () => number;
}

function filesButton(id: string, count: number, t: Strings): string {
  if (!count) return '';
  const open = t.table.showFiles(count);
  return `<button type="button" class="files" aria-expanded="false" aria-controls="${id}" data-open="${h(open)}" data-close="${h(t.table.hideFiles)}">${h(open)}</button>`;
}

function timeCell(ms: number, ctx: Ctx): string {
  const width = ctx.maxMs > 0 ? Math.max(2, Math.round((ms / ctx.maxMs) * 100)) : 0;
  return `<td class="num time" data-label="${h(ctx.t.table.mainThread)}"><span class="tbar" aria-hidden="true"><span style="width:${ms > 0 ? width : 0}%"></span></span><span>${h(formatMs(ms, ctx.lang))}</span></td>`;
}

function impactCell(p: Piece, ctx: Ctx): string {
  const {t, lang} = ctx;
  if (!p.impact) return `<td class="num" data-label="${h(t.table.impact)}"><span class="muted" aria-hidden="true">·</span><span class="sr">${h(t.table.notMeasured)}</span></td>`;
  const i = p.impact;
  return `<td class="num" data-label="${h(t.table.impact)}"><span><span class="gain${i.withinNoise ? ' noise' : ''}">${h(signed(i.mainThreadMs, v => formatMs(v, lang)))}</span>${i.withinNoise ? `<small>${h(t.impactWithinNoise)}</small>` : ''}</span></td>`;
}

function pieceRows(p: Piece, ctx: Ctx): string {
  const {report, t, lang} = ctx;
  const id = `files-${ctx.next()}`;
  const main = mainEvidence(p);
  const cols = report.impact ? 6 : 5;
  const how = `<p class="how"><b>${h(t.table.how)}:</b> ${h(p.evidence.map(e => t.evidence[e]).join(', '))}</p>`;
  const patterns = p.impact ? `<p class="patterns"><code>${p.impact.patterns.map(h).join(' ')}</code></p>` : '';
  return `<tr>
<th scope="row"><span class="pname">${h(ownerLabel(p, report, t))}</span><small>${h(t.kind[p.kind])}${main ? ` · ${h(t.evidence[main])}` : ''}</small>${filesButton(id, p.urls.length, t)}</th>
<td data-label="${h(t.table.weight)}">${weightBadge(p.grade, t)}</td>
${timeCell(p.mainThreadMs, ctx)}
<td class="num" data-label="${h(t.table.transfer)}">${h(formatKB(p.transferBytes, lang))}</td>
<td class="num" data-label="${h(t.table.requests)}">${p.requests}</td>
${report.impact ? impactCell(p, ctx) : ''}
</tr>
${p.urls.length ? `<tr class="files-row" id="${id}" hidden><td colspan="${cols}">${how}${patterns}${urlList(p, t, lang)}</td></tr>` : ''}`;
}

function piecesTable(list: Piece[], ctx: Ctx, caption: string): string {
  const {t, report} = ctx;
  return `<div class="tablewrap"><table class="data">
<caption class="sr">${h(caption)}</caption>
<thead><tr><th scope="col">${h(t.table.piece)}</th><th scope="col">${h(t.table.weight)}</th><th scope="col" class="num">${h(t.table.mainThread)}</th><th scope="col" class="num">${h(t.table.transfer)}</th><th scope="col" class="num">${h(t.table.requests)}</th>${report.impact ? `<th scope="col" class="num">${h(t.table.impact)}</th>` : ''}</tr></thead>
<tbody>${list.map(p => pieceRows(p, ctx)).join('')}</tbody>
</table></div>`;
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
  return `<article class="card leftover"><h3>${ICON.warn}<span>${h(copy.title(l, names))}</span></h3><p>${h(copy.body)}</p><ul class="urls">${urls}</ul></article>`;
}

export function renderHtml(report: Report): string {
  const lang = report.lang;
  const t = strings(lang);
  const share = buildShare(report.pieces);
  const pieces = report.pieces.filter(isPiece);
  const main = pieces.filter(p => p.squares > 0 || (p.grade && p.grade !== 'good'));
  const minor = pieces.filter(p => !main.includes(p));
  const others = report.pieces.filter(p => !isPiece(p)).sort((a, b) => b.mainThreadMs - a.mainThreadMs || b.transferBytes - a.transferBytes);
  const tone = VERDICT_TONE[report.verdict];
  const site = host(report.finalUrl);
  const m = report.metrics;
  let rowId = 0;
  const ctx: Ctx = {report, t, lang, maxMs: Math.max(0, ...pieces.map(p => p.mainThreadMs)), next: () => ++rowId};

  const metric = (label: string, hint: string, value: string, rating?: Rating) =>
    `<div class="metric"><dt>${h(label)}${hint ? ` <span class="hint">${h(hint)}</span>` : ''}</dt><dd><b>${value}</b>${rating ? `<span class="rate rate-${rating}">${ICON[RATING_TONE[rating]]}${h(t.rating[rating])}</span>` : ''}</dd></div>`;
  const metrics = [
    metric(t.metrics.score, t.metricHint.score, m.performanceScore === null ? '·' : `${m.performanceScore}<small>/100</small>`, m.performanceScore === null ? undefined : rateScore(m.performanceScore)),
    metric(t.metrics.lcp, t.metricHint.lcp, m.lcp === null ? '·' : h(formatMs(m.lcp, lang)), m.lcp === null ? undefined : rateBelow(m.lcp, METRIC_LIMITS.lcpMs)),
    metric(t.metrics.tbt, t.metricHint.tbt, m.tbt === null ? '·' : h(formatMs(m.tbt, lang)), m.tbt === null ? undefined : rateBelow(m.tbt, METRIC_LIMITS.tbtMs)),
    metric(t.metrics.transfer, t.metricHint.transfer, h(formatKB(report.totals.transferBytes, lang)), rateBelow(report.totals.transferBytes / 1024, METRIC_LIMITS.transferKB)),
  ].join('');

  const first = main.find(p => p.grade && p.grade !== 'good');
  const nextStep = first
    ? `<p class="next">${h(
        t.startWith(
          ownerLabel(first, report, t),
          first.gradeReason === 'transfer' ? t.amountBytes(formatKB(first.transferBytes, lang)) : t.amountTime(formatMs(first.mainThreadMs, lang)),
        ),
      )}</p>`
    : '';

  const warnings = report.warnings
    .filter(w => t.warnings[w])
    .map(w => `<p class="notice">${ICON.warn}<span>${h(t.warnings[w]!)}</span></p>`)
    .join('');

  const segmentName = (s: (typeof share.segments)[number]) => (s.id === 'pieces' ? t.shareApps : ownerLabel(s.piece!, report, t));
  const bar = share.segments.map(s => `<span style="flex:${s.ms.toFixed(1)} 1 0;background:${s.color}"></span>`).join('');
  const shareList = share.segments
    .map(
      s =>
        `<li${s.id === 'pieces' ? ' class="apps"' : ''}><span class="sw" style="background:${s.color}"></span><span class="sname">${h(segmentName(s))}</span><span class="spct">${h(formatPercent(s.percent, lang))}</span><span class="sms">${h(formatMs(s.ms, lang))}</span></li>`,
    )
    .join('');

  const piecesSection = pieces.length
    ? `${piecesTable(main, ctx, t.piecesTitle)}${
        minor.length ? `<details class="more"><summary>${h(t.morePieces(minor.length))}</summary>${piecesTable(minor, ctx, t.morePieces(minor.length))}</details>` : ''
      }`
    : '';

  const othersRows = others
    .map(p => {
      const id = `files-${ctx.next()}`;
      const pct = share.segments.find(s => s.piece === p)?.percent ?? 0;
      return `<tr><th scope="row"><span class="pname">${h(ownerLabel(p, report, t))}</span>${filesButton(id, p.urls.length, t)}</th><td class="num" data-label="${h(t.table.mainThread)}"><span>${h(formatMs(p.mainThreadMs, lang))} <span class="muted">(${h(formatPercent(pct, lang))})</span></span></td><td class="num" data-label="${h(t.table.transfer)}">${h(formatKB(p.transferBytes, lang))}</td><td class="num" data-label="${h(t.table.requests)}">${p.requests}</td></tr>${
        p.urls.length ? `<tr class="files-row" id="${id}" hidden><td colspan="4">${urlList(p, t, lang)}</td></tr>` : ''
      }`;
    })
    .join('');

  const tested = pieces.filter(p => p.impact).sort((a, b) => b.impact!.mainThreadMs - a.impact!.mainThreadMs);
  const ms = (v: number | null) => (v === null ? '·' : signed(v, x => formatMs(x, lang)));
  const impactRows = tested
    .map(p => {
      const i = p.impact!;
      const score = i.scorePoints === null ? '·' : `${i.scorePoints >= 0 ? '+' : '−'}${Math.abs(Math.round(i.scorePoints))}`;
      return `<tr${i.withinNoise ? ' class="noise"' : ''}><th scope="row">${h(ownerLabel(p, report, t))}${i.withinNoise ? `<small>${h(t.impactWithinNoise)}</small>` : ''}</th><td class="num" data-label="${h(t.impactColumns.mainThread)}">${h(ms(i.mainThreadMs))}</td><td class="num" data-label="${h(t.impactColumns.tbt)}">${h(ms(i.tbtMs))}</td><td class="num" data-label="${h(t.impactColumns.lcp)}">${h(ms(i.lcpMs))}</td><td class="num" data-label="${h(t.impactColumns.score)}">${h(score)}</td><td class="num" data-label="${h(t.impactColumns.transfer)}">${h(signed(i.transferBytes, x => formatKB(x, lang)))}</td></tr>`;
    })
    .join('');
  const impactTable = tested.length
    ? `<div class="tablewrap"><table class="data itable"><caption class="sr">${h(t.impactTitle)}</caption><thead><tr><th scope="col">${h(t.table.piece)}</th><th scope="col" class="num">${h(t.impactColumns.mainThread)}</th><th scope="col" class="num">${h(t.impactColumns.tbt)}</th><th scope="col" class="num">${h(t.impactColumns.lcp)}</th><th scope="col" class="num">${h(t.impactColumns.score)}</th><th scope="col" class="num">${h(t.impactColumns.transfer)}</th></tr></thead><tbody>${impactRows}</tbody></table></div>`
    : '';
  const impactSection = report.impact
    ? `<section class="block" aria-labelledby="impact-title"><h2 id="impact-title">${h(t.impactTitle)}</h2><p class="intro">${h(t.impactIntro(report.impact.runs))}</p>${impactTable}<p class="notice">${ICON.warn}<span>${h(t.impactNoise)}</span></p></section>`
    : `<section class="block" aria-labelledby="impact-title"><h2 id="impact-title">${h(t.impactTitle)}</h2><p class="intro">${h(t.impactNotRun)}</p></section>`;

  const leftovers = report.leftovers.length
    ? `<div class="leftovers">${report.leftovers.map(l => leftoverCard(l, report, t)).join('')}</div>`
    : `<p class="intro">${h(t.noLeftovers)}</p>`;

  const glossary = t
    .glossary(glossaryNumbers())
    .map(g => `<div><dt>${h(g.term)}</dt><dd>${h(g.text)}</dd></div>`)
    .join('');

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
:root{--bg:#e6e9ee;--card:#eceef2;--sunken:#dde1e7;--ink:#111317;--ink-2:#2b2e35;--ink-3:#4f5663;--line:#c2c9d3;--line-strong:#9aa3b0;--red:#c8102e;--red-text:#a20c24;
--good:#17603c;--good-bg:#d4e9dc;--warn:#6b4100;--warn-bg:#f3e2c2;--bad:#9c1b16;--bad-bg:#f6d8d5;--bar:#3a4250;
--raise:6px 6px 16px #a3aebf66,-6px -6px 16px #ffffffd9;color-scheme:light}
*{box-sizing:border-box}
[hidden]{display:none!important}
html{background:var(--bg)}
body{margin:0;background:var(--bg);color:var(--ink-2);font:16px/1.6 "Instrument Sans",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--red-text);text-underline-offset:3px}a:hover{color:var(--red)}
:focus-visible{outline:3px solid var(--red);outline-offset:2px;border-radius:4px}
h1,h2,h3{color:var(--ink);font-weight:600;margin:0;line-height:1.2}
.skip{position:absolute;left:16px;top:-60px;background:var(--ink);color:#fff;padding:10px 16px;border-radius:8px;z-index:2}.skip:focus{top:12px;color:#fff}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}
header.top{display:flex;justify-content:space-between;align-items:center;gap:12px 24px;flex-wrap:wrap;padding-top:28px;padding-bottom:28px}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none}
.brand span{font-weight:600;font-size:18px;letter-spacing:.2em;color:var(--ink)}
.measured{margin:0;font-size:14px;color:var(--ink-3)}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;box-shadow:var(--raise);padding:28px}
.summary{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:32px;align-items:start}
.site{margin:0 0 10px;font-size:16px;color:var(--ink-3)}.site strong{color:var(--ink);font-weight:600;overflow-wrap:anywhere}
.summary h1{display:flex;align-items:center;gap:12px;font-size:clamp(30px,4.6vw,44px);margin:0 0 14px}
.summary h1 svg{width:32px;height:32px;flex:none}
.tone-good{color:var(--good)}.tone-warn{color:var(--warn)}.tone-bad{color:var(--bad)}
.summary h1 span{color:var(--ink)}
.lead{font-size:19px;line-height:1.5;color:var(--ink);margin:0 0 8px;max-width:52ch}
.why{font-size:15px;color:var(--ink-3);margin:0 0 16px;max-width:60ch}
.next{display:inline-block;margin:0;padding:10px 14px;border-radius:10px;background:var(--bg);border:1px solid var(--line);font-weight:500;color:var(--ink)}
.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0}
.metric{background:var(--bg);border:1px solid var(--line);border-radius:14px;padding:14px 16px}
.metric dt{font-size:14px;color:var(--ink-2);line-height:1.35}.metric .hint{color:var(--ink-3);font-size:12px;border:1px solid var(--line);border-radius:4px;padding:0 4px;margin-left:2px;white-space:nowrap}
.metric dd{margin:6px 0 0;display:flex;flex-direction:column;gap:4px}
.metric b{font-size:26px;font-weight:600;color:var(--ink);line-height:1.1;font-variant-numeric:tabular-nums}.metric b small{font-size:15px;font-weight:500;color:var(--ink-3)}
.rate{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:500}.rate-good{color:var(--good)}.rate-average{color:var(--warn)}.rate-poor{color:var(--bad)}
.notice{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:12px;background:var(--warn-bg);border:1px solid #d9b27a;color:var(--warn);font-size:15px;margin:14px 0 0}.notice svg{flex:none;margin-top:3px}
section.block,section.card{margin-top:40px}
h2{font-size:26px;margin-bottom:6px}
.intro{margin:0 0 18px;max-width:70ch;color:var(--ink-2)}
.muted{color:var(--ink-3)}
.bar{display:flex;gap:3px;height:30px;border-radius:8px;overflow:hidden;margin:4px 0 18px}
.bar span{min-width:4px}
.share{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 32px}
.share li{display:grid;grid-template-columns:16px minmax(0,1fr) auto auto;gap:12px;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)}
.share .apps .sname{font-weight:600;color:var(--ink)}
.sw{width:16px;height:16px;border-radius:4px;border:1px solid #00000026}
.spct{font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}.sms{color:var(--ink-3);font-variant-numeric:tabular-nums;min-width:4.5em;text-align:right}
.tablewrap{background:var(--card);border:1px solid var(--line);border-radius:18px;box-shadow:var(--raise);overflow:hidden}
.data{width:100%;border-collapse:collapse;font-size:15px}
.data th,.data td{padding:14px 16px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}
.data tbody tr:last-child>*{border-bottom:0}
.data thead th{font-size:14px;font-weight:600;color:var(--ink-2);background:var(--sunken);vertical-align:bottom}
.data .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.data tbody th{font-weight:400;min-width:200px}
.pname{display:block;font-weight:600;color:var(--ink);overflow-wrap:anywhere}
.data small{display:block;font-size:13px;color:var(--ink-3)}
.files{margin-top:6px;padding:2px 0;border:0;background:none;font:inherit;font-size:14px;color:var(--red-text);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.files:hover{color:var(--red)}
.time{min-width:170px}.time>span:last-child{display:inline-block;min-width:4.2em}
.tbar{display:inline-block;width:90px;height:8px;border-radius:4px;background:var(--sunken);margin-right:10px;vertical-align:middle;border:1px solid var(--line)}
.tbar span{display:block;height:100%;border-radius:4px;background:var(--bar)}
.weight{display:inline-flex;align-items:center;gap:8px;padding:4px 10px;border-radius:999px;font-size:14px;font-weight:500;white-space:nowrap;border:1px solid transparent}
.meter{display:inline-flex;gap:2px}.meter i{display:block;width:5px;height:12px;border-radius:1px;background:currentColor;opacity:.22}.meter i.on{opacity:1}
.w-blunder{background:var(--bad-bg);color:var(--bad);border-color:#e0a7a2}.w-mistake{color:var(--bad);border-color:#d68d87}.w-inaccuracy{color:var(--warn);border-color:#d9b27a}.w-good{color:var(--good);border-color:#a9cdb8}
.gain{font-weight:600;color:var(--good)}.gain.noise{font-weight:500;color:var(--ink-3)}
.files-row td{background:var(--sunken);padding:4px 16px 16px}
.how{font-size:14px;margin:10px 0 6px}.how b{color:var(--ink)}
.patterns{font-size:13px;margin:6px 0 8px}.patterns code{color:var(--ink-3);overflow-wrap:anywhere}
.urls{list-style:none;margin:0;padding:0;font-size:14px}
.urls li{display:flex;flex-direction:column;padding:7px 0;border-bottom:1px dashed var(--line-strong)}.urls li:last-child{border-bottom:0}.urls li b{color:var(--ink)}
.u{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px;color:var(--ink);overflow-wrap:anywhere}
.meta{color:var(--ink-3);font-size:13px}
.status.bad{color:var(--bad);font-weight:600}
.more{margin-top:12px}
.more>summary{display:inline-block;padding:10px 0;cursor:pointer;color:var(--red-text);font-weight:500;text-decoration:underline;text-underline-offset:3px}
.more>summary::marker{color:var(--red-text)}
.more .tablewrap{margin-top:8px}
.itable .noise td{color:var(--ink-3)}.itable tbody td{color:var(--good);font-weight:600}.itable .noise td{font-weight:500;color:var(--ink-3)}
.leftovers{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:20px;align-items:start}
.leftover{padding:22px}.leftover h3{font-size:17px;display:flex;gap:10px;align-items:flex-start}.leftover h3 svg{color:var(--warn);flex:none;margin-top:3px}
.leftover p{font-size:15px;margin:8px 0 12px}
.glossary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 32px;margin:0}
.glossary div{padding:12px 0;border-bottom:1px solid var(--line)}
.glossary dt{font-weight:600;color:var(--ink)}.glossary dd{margin:4px 0 0;font-size:15px}
.method p{max-width:75ch;font-size:15px;margin:0 0 12px}
.foot{margin-top:56px;padding:24px 0 48px;border-top:1px solid var(--line);display:grid;gap:8px;font-size:14px;color:var(--ink-3)}
.foot p{margin:0;max-width:90ch}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (max-width:900px){.summary{grid-template-columns:1fr}.share,.glossary{grid-template-columns:1fr}}
@media (max-width:760px){.wrap{padding:0 16px}.card{padding:20px}h2{font-size:23px}.lead{font-size:18px}
.metric b{font-size:22px}
.data thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.data,.data tbody,.data tr,.data th,.data td{display:block;width:100%}
.data tbody tr{padding:12px 16px;border-bottom:1px solid var(--line)}.data tbody tr:last-child{border-bottom:0}
.data tbody th,.data td{border:0;padding:4px 0;min-width:0}
.data td{display:flex;justify-content:space-between;align-items:center;gap:12px;text-align:right}
.data td::before{content:attr(data-label);color:var(--ink-3);font-size:14px;text-align:left;white-space:normal}
.data td.time{min-width:0}.tbar{width:60px}
.data .files-row{padding:0 16px 12px}.data .files-row td{display:block;text-align:left;padding:4px 12px 12px;border-radius:10px}.data .files-row td::before{content:none}
}
@media print{.card,.tablewrap,.metric{box-shadow:none}.files,.skip{display:none}body{background:#fff}html{background:#fff}}
</style>
<noscript><style>.files{display:none}tr.files-row[hidden]{display:table-row!important}</style></noscript>
</head>
<body>
<a class="skip" href="#main">${h(t.skipLink)}</a>
<header class="top wrap">
<a class="brand" href="${REPO_URL}">${CROWN}<span>GAMBIT</span></a>
<p class="measured">${h(t.measured(formatDate(report.fetchTime, lang), report.tool.lighthouseVersion))} · ${h(t.mobile)}</p>
</header>
<main id="main" class="wrap">

<section class="card summary" aria-labelledby="verdict">
<div>
<p class="site">${h(t.reportFor)} <strong>${h(site)}</strong></p>
<h1 id="verdict" class="tone-${tone}">${ICON[tone]}<span>${h(t.verdict[report.verdict])}</span></h1>
<p class="lead">${h(t.shareSummary(share.piecesCount, formatPercent(share.piecesPercent, lang)))}</p>
<p class="why">${h(t.verdictLine[report.verdict])}</p>
${nextStep}
${warnings}
</div>
<dl class="metrics">${metrics}</dl>
</section>

<section class="card" aria-labelledby="share-title">
<h2 id="share-title">${h(t.shareTitle)}</h2>
<p class="intro">${h(t.shareIntro(formatMs(share.totalMs, lang)))}</p>
<div class="bar" aria-hidden="true">${bar}</div>
<ul class="share">${shareList}</ul>
</section>

<section class="block" aria-labelledby="pieces-title">
<h2 id="pieces-title">${h(t.piecesTitle)}</h2>
<p class="intro">${h(pieces.length ? t.piecesIntro : t.noPieces)}</p>
${piecesSection}
</section>

${impactSection}

<section class="block" aria-labelledby="leftovers-title">
<h2 id="leftovers-title">${h(t.leftoversTitle)}</h2>
<p class="intro">${h(t.leftoversIntro)}</p>
${leftovers}
</section>

<section class="block" aria-labelledby="other-title">
<h2 id="other-title">${h(t.otherTitle)}</h2>
<p class="intro">${h(t.otherIntro)}</p>
<div class="tablewrap"><table class="data"><caption class="sr">${h(t.otherTitle)}</caption><thead><tr><th scope="col">${h(t.table.part)}</th><th scope="col" class="num">${h(t.table.mainThread)}</th><th scope="col" class="num">${h(t.table.transfer)}</th><th scope="col" class="num">${h(t.table.requests)}</th></tr></thead><tbody>${othersRows}</tbody></table></div>
</section>

<section class="card" aria-labelledby="glossary-title">
<h2 id="glossary-title">${h(t.glossaryTitle)}</h2>
<dl class="glossary">${glossary}</dl>
</section>

<section class="block method" aria-labelledby="method-title">
<h2 id="method-title">${h(t.methodTitle)}</h2>
${t.method.map(p => `<p>${h(p)}</p>`).join('')}
</section>

</main>
<footer class="wrap"><div class="foot">
<p>${h(t.tagline)} ${h(t.madeBy)} <a href="${REPO_URL}">${h(REPO_URL.replace('https://', ''))}</a> · v${h(report.tool.version)}</p>
<p>${h(t.disclaimer)}</p>
</div></footer>
<script>
document.querySelectorAll('button.files').forEach(function(b){
b.addEventListener('click',function(){
var row=document.getElementById(b.getAttribute('aria-controls'));if(!row)return;
var open=b.getAttribute('aria-expanded')!=='true';
b.setAttribute('aria-expanded',String(open));row.hidden=!open;b.textContent=open?b.getAttribute('data-close'):b.getAttribute('data-open');
});
});
</script>
</body>
</html>
`;
}
