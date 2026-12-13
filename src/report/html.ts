/**
 * The self-contained HTML report: one file, no external requests, fonts embedded.
 *
 * Written for store owners: every rating is a word, every number has a plain label, and the
 * technical names (LCP, TBT, main thread) are explained in a glossary at the end. Red King
 * look (light surfaces, Rojo Rey, Instrument Sans, the crown) with borders as well as shadows,
 * AA contrast, real tables and keyboard-friendly controls. Icons come from Phosphor (./icons.ts).
 *
 * With several pages, a first tab shows them side by side (the numbers of each page and a map of
 * each app's weight on every page), then a tab per page with the full report.
 *
 * Layout rules: only the summary is raised; every other section sits flat on the page. Corners
 * are 16px for containers, 8px for blocks inside them, 3px for small marks, and weight badges
 * are pills. Rojo Rey is the only accent; green, amber and red appear only as ratings.
 */
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {isPiece} from '../grade.js';
import {formatDate, formatKB, formatMs, formatPercent, formatScore, strings, type Lang, type Rating, type Strings} from '../i18n.js';
import {unwrapProxy} from '../attribute/classify.js';
import {fileName} from '../media.js';
import {groupByPage, pageKind, pagePath, pageTitles} from '../pages.js';
import {THEME_STORE_KINDS, themeStoreNotes} from '../theme-store.js';
import {APP_PAGE_KINDS, appCheckNotes, appName} from '../app-check.js';
import type {AppCheck, Evidence, FormFactor, Grade, Leftover, MediaFile, MediaGroup, Piece, Report, ThemeStoreCheck} from '../types.js';
import {icon, type IconName} from './icons.js';
import {METRIC_LIMITS, buildShare, byProfile, glossaryNumbers, rateBelow, rateScore} from './summary.js';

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

const VERDICT_TONE = {light: 'good', heavy: 'warn', 'too-heavy': 'bad'} as const;
const RATING_TONE: Record<Rating, IconName> = {good: 'good', average: 'warn', poor: 'bad'};
/** Shown where a number is missing or was not measured. */
const NONE = '-';
/** How many of the three meter steps each weight fills. */
const LEVEL: Record<Grade, number> = {'very-heavy': 3, heavy: 2, 'a-bit-heavy': 1, light: 0};
/** Light apps and tags under this share of the processor time go to the "lighter" list. */
const MAIN_TABLE_SHARE = 0.01;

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
  if ((m = /^Pixel · (.+)$/.exec(name))) return t.names.namedPixel(localName(m[1]!, t));
  if ((m = /^Custom pixel (\S+)$/.exec(name))) return t.names.customPixel(m[1]!);
  if ((m = /^App extension (\S+)$/.exec(name))) return t.names.appExtension(m[1]!);
  if ((m = /^App proxy (\S+)$/.exec(name))) return t.names.appProxy(m[1]!);
  return name;
}

/** Strongest evidence first: the one shown under the name. */
const EVIDENCE_RANK: Evidence[] = ['app-block', 'extension', 'scripttag', 'web-pixel', 'config-id', 'app-proxy', 'third-party-web', 'name-match', 'initiator', 'pasted-code', 'host', 'video-player', 'theme-path', 'shopify', 'document'];
function mainEvidence(p: Pick<Piece, 'evidence'>): Evidence | undefined {
  return EVIDENCE_RANK.find(e => p.evidence.includes(e)) ?? p.evidence[0];
}

/** The weight of an app or tag: always a word, plus a three-step meter for scanning. */
export function weightBadge(grade: Grade | undefined, t: Strings, words: Record<Grade, string> = t.grade): string {
  if (!grade) return '';
  const steps = [1, 2, 3].map(i => `<i${i <= LEVEL[grade] ? ' class="on"' : ''}></i>`).join('');
  return `<span class="weight w-${grade}"><span class="meter" aria-hidden="true">${steps}</span>${h(words[grade])}</span>`;
}

function signed(value: number, format: (v: number) => string): string {
  const sign = value > 0 ? '−' : value < 0 ? '+' : '';
  return `${sign}${format(Math.abs(value))}`;
}

function urlList(p: Piece, t: Strings, lang: Lang): string {
  const rows = p.urls.slice(0, URLS_PER_PIECE).map(u => {
    const status = u.statusCode >= 400 ? ` <span class="status bad">${u.statusCode}</span>` : '';
    const meta = [`${h(u.resourceType)}${status}`, h(formatKB(u.transferBytes, lang)), u.mainThreadMs >= 1 ? h(formatMs(u.mainThreadMs, lang)) : '', h(t.evidence[u.evidence])];
    return `<li><span class="u" title="${h(u.url)}">${h(u.url.replace(/^https?:\/\//, ''))}</span><span class="meta">${meta.filter(Boolean).map(x => `<span>${x}</span>`).join('')}</span></li>`;
  });
  const more = p.urls.length > URLS_PER_PIECE ? `<li class="muted">${h(t.moreUrls(p.urls.length - URLS_PER_PIECE))}</li>` : '';
  return `<ul class="urls">${rows.join('')}${more}</ul>`;
}

/** Who loaded a file of the theme and media section: an app or tag by name, the theme, Shopify... */
export function mediaOwner(f: {ownerId?: string; videoPlayer?: true}, report: Pick<Report, 'facts' | 'pieces'>, t: Strings): string | null {
  if (f.videoPlayer) return t.media.themePlayer;
  const piece = report.pieces.find(p => p.id === f.ownerId);
  if (!piece) return null;
  return isPiece(piece) || piece.kind === 'theme' ? ownerLabel(piece, report, t) : t.kind[piece.kind];
}

const LCP_LABEL_LENGTH = 80;

/** One sentence on the Largest Contentful Paint element, or null if Lighthouse found none. */
export function lcpSentence(report: Report, t: Strings): string | null {
  const lcp = report.themeAndMedia?.lcp;
  if (!lcp) return null;
  const time = report.metrics.lcp === null ? null : formatMs(report.metrics.lcp, report.lang);
  if (lcp.type === 'text') {
    const label = lcp.label && [...lcp.label].length > LCP_LABEL_LENGTH ? `${[...lcp.label].slice(0, LCP_LABEL_LENGTH - 1).join('')}…` : lcp.label;
    return t.media.lcpText(time, label ?? null);
  }
  const size = lcp.transferBytes === undefined ? null : formatKB(lcp.transferBytes, report.lang);
  return (lcp.type === 'video' ? t.media.lcpVideo : t.media.lcpImage)(time, lcp.url ? fileName(lcp.url) : null, size, mediaOwner(lcp, report, t));
}

/** The groups of the theme and media section, in report order, with their names. */
export function mediaGroups(report: Report, t: Strings): [name: string, group: MediaGroup][] {
  const m = report.themeAndMedia;
  if (!m) return [];
  return [
    [report.facts.headless ? t.media.groups.storefrontCode : t.media.groups.themeCode, m.themeCode],
    [t.media.groups.images, m.images],
    [t.media.groups.videos, m.videos],
    [t.media.groups.fonts, m.fonts],
  ];
}

function mediaList(files: MediaFile[], report: Report, t: Strings, lang: Lang, showOwner: boolean): string {
  const rows = files.slice(0, URLS_PER_PIECE).map(f => {
    const owner = showOwner ? mediaOwner(f, report, t) : null;
    const meta = [weightBadge(f.grade, t, t.media.grade), h(formatKB(f.transferBytes, lang)), f.mainThreadMs >= 1 ? h(formatMs(f.mainThreadMs, lang)) : '', owner ? h(owner) : ''];
    return `<li><span class="u" title="${h(f.url)}">${h(f.url.replace(/^https?:\/\//, ''))}</span><span class="meta">${meta.filter(Boolean).map(x => `<span>${x}</span>`).join('')}</span></li>`;
  });
  const more = files.length > URLS_PER_PIECE ? `<li class="muted">${h(t.moreUrls(files.length - URLS_PER_PIECE))}</li>` : '';
  return `<ul class="urls">${rows.join('')}${more}</ul>`;
}

interface Ctx {
  report: Report;
  t: Strings;
  lang: Lang;
  /** Next id for a files row. */
  next: () => number;
}

function filesButton(id: string, count: number, t: Strings): string {
  if (!count) return '';
  const open = t.table.showFiles(count);
  return `<button type="button" class="files" aria-expanded="false" aria-controls="${id}" data-open="${h(open)}" data-close="${h(t.table.hideFiles)}">${h(open)}</button>`;
}

function timeCell(ms: number, ctx: Ctx): string {
  return `<td class="num" data-label="${h(ctx.t.table.mainThread)}">${h(formatMs(ms, ctx.lang))}</td>`;
}

function impactCell(p: Piece, ctx: Ctx): string {
  const {t, lang} = ctx;
  if (!p.impact) return `<td class="num" data-label="${h(t.table.impact)}"><span class="muted" aria-hidden="true">${NONE}</span><span class="sr">${h(t.table.notMeasured)}</span></td>`;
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

function leftoverCard(l: Leftover, report: Report, t: Strings, level: number): string {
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
  return `<article class="leftover"><h${level} class="lt">${icon('warn')}<span>${h(copy.title(l, names))}</span></h${level}><p>${h(copy.body)}</p><ul class="urls">${urls}</ul></article>`;
}

interface PanelOptions {
  t: Strings;
  /**
   * One of several panels (profiles or pages): ids get `key` as prefix, the panel gets `title` and
   * the headings go one level down.
   */
  panel?: {key: string; title: string; detail: string};
  next: () => number;
}

/** Everything about one profile: summary, share, apps and tags, impact, leftovers, the rest. */
function panelHtml(report: Report, o: PanelOptions): string {
  const lang = report.lang;
  const {t, panel} = o;
  const combined = Boolean(panel);
  const id = (name: string) => (panel ? `${panel.key}-${name}` : name);
  // In print both profiles show at once: the profile name keeps each section's name unique.
  const label = (name: string) => (combined ? `${id(name)} ${id('profile-name')}` : name);
  /** Heading tags: the verdict, the section titles and the leftover cards. */
  const [hv, hb, hc] = combined ? ['h3', 'h3', 'h4'] : ['h1', 'h2', 'h3'];
  const share = buildShare(report.pieces);
  const pieces = report.pieces.filter(isPiece);
  const main = pieces.filter(p => (p.grade && p.grade !== 'light') || (share.totalMs > 0 && p.mainThreadMs / share.totalMs >= MAIN_TABLE_SHARE));
  const minor = pieces.filter(p => !main.includes(p));
  const others = report.pieces.filter(p => !isPiece(p)).sort((a, b) => b.mainThreadMs - a.mainThreadMs || b.transferBytes - a.transferBytes);
  const tone = VERDICT_TONE[report.verdict];
  const site = host(report.finalUrl);
  const m = report.metrics;
  const limits = METRIC_LIMITS[report.formFactor];
  const ctx: Ctx = {report, t, lang, next: o.next};

  const metric = (label: string, hint: string, value: string, rating?: Rating) =>
    `<div class="metric"><dt>${h(label)}${hint ? ` <span class="hint">(${h(hint)})</span>` : ''}</dt><dd><b>${value}</b>${rating ? `<span class="rate rate-${rating}">${icon(RATING_TONE[rating], 16)}${h(t.rating[rating])}</span>` : ''}</dd></div>`;
  const metrics = [
    metric(t.metrics.score, t.metricHint.score, m.performanceScore === null ? NONE : `${m.performanceScore}<small>/100</small>`, m.performanceScore === null ? undefined : rateScore(m.performanceScore)),
    metric(t.metrics.lcp, t.metricHint.lcp, m.lcp === null ? NONE : h(formatMs(m.lcp, lang)), m.lcp === null ? undefined : rateBelow(m.lcp, limits.lcpMs)),
    metric(t.metrics.tbt, t.metricHint.tbt, m.tbt === null ? NONE : h(formatMs(m.tbt, lang)), m.tbt === null ? undefined : rateBelow(m.tbt, limits.tbtMs)),
    metric(t.metrics.transfer, t.metricHint.transfer, h(formatKB(report.totals.transferBytes, lang)), rateBelow(report.totals.transferBytes / 1024, limits.transferKB)),
  ].join('');

  const first = main.find(p => p.grade && p.grade !== 'light');
  const nextStep = first
    ? `<p class="next">${icon('arrow')}<span>${h(
        t.startWith(
          ownerLabel(first, report, t),
          first.gradeReason === 'transfer' ? t.amountBytes(formatKB(first.transferBytes, lang)) : t.amountTime(formatMs(first.mainThreadMs, lang)),
        ),
      )}</span></p>`
    : '';

  const warnings = report.warnings
    .filter(w => t.warnings[w])
    .map(w => `<p class="notice">${icon('warn')}<span>${h(t.warnings[w]!)}</span></p>`)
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
  const ms = (v: number | null) => (v === null ? NONE : signed(v, x => formatMs(x, lang)));
  const impactRows = tested
    .map(p => {
      const i = p.impact!;
      const score = i.scorePoints === null ? NONE : `${i.scorePoints >= 0 ? '+' : '−'}${Math.abs(Math.round(i.scorePoints))}`;
      return `<tr${i.withinNoise ? ' class="noise"' : ''}><th scope="row">${h(ownerLabel(p, report, t))}${i.withinNoise ? `<small>${h(t.impactWithinNoise)}</small>` : ''}</th><td class="num" data-label="${h(t.impactColumns.mainThread)}">${h(ms(i.mainThreadMs))}</td><td class="num" data-label="${h(t.impactColumns.tbt)}">${h(ms(i.tbtMs))}</td><td class="num" data-label="${h(t.impactColumns.lcp)}">${h(ms(i.lcpMs))}</td><td class="num" data-label="${h(t.impactColumns.score)}">${h(score)}</td><td class="num" data-label="${h(t.impactColumns.transfer)}">${h(signed(i.transferBytes, x => formatKB(x, lang)))}</td></tr>`;
    })
    .join('');
  const impactTable = tested.length
    ? `<div class="tablewrap"><table class="data itable"><caption class="sr">${h(t.impactTitle)}</caption><thead><tr><th scope="col">${h(t.table.piece)}</th><th scope="col" class="num">${h(t.impactColumns.mainThread)}</th><th scope="col" class="num">${h(t.impactColumns.tbt)}</th><th scope="col" class="num">${h(t.impactColumns.lcp)}</th><th scope="col" class="num">${h(t.impactColumns.score)}</th><th scope="col" class="num">${h(t.impactColumns.transfer)}</th></tr></thead><tbody>${impactRows}</tbody></table></div>`
    : '';
  const impactSection = report.impact
    ? `<section class="block" aria-labelledby="${label('impact-title')}"><${hb} class="bt" id="${id('impact-title')}">${h(t.impactTitle)}</${hb}><p class="intro">${h(t.impactIntro(report.impact.runs))}</p>${impactTable}<p class="notice">${icon('warn')}<span>${h(t.impactNoise)}</span></p></section>`
    : `<section class="block" aria-labelledby="${label('impact-title')}"><${hb} class="bt" id="${id('impact-title')}">${h(t.impactTitle)}</${hb}><p class="intro">${h(t.impactNotRun)}</p></section>`;

  const lcp = lcpSentence(report, t);
  const mediaRows = mediaGroups(report, t)
    .map(([name, g], i) => {
      const rowId = `files-${ctx.next()}`;
      return `<tr><th scope="row"><span class="pname">${h(name)}</span>${filesButton(rowId, g.files.length, t)}</th><td class="num" data-label="${h(t.media.files)}">${g.count}</td><td class="num" data-label="${h(t.table.mainThread)}">${h(formatMs(g.mainThreadMs, lang))}</td><td class="num" data-label="${h(t.table.transfer)}">${h(formatKB(g.transferBytes, lang))}</td></tr>${
        g.files.length ? `<tr class="files-row" id="${rowId}" hidden><td colspan="4">${mediaList(g.files, report, t, lang, i > 0)}</td></tr>` : ''
      }`;
    })
    .join('');
  const mediaSection = report.themeAndMedia
    ? `<section class="block" aria-labelledby="${label('media-title')}">
<${hb} class="bt" id="${id('media-title')}">${h(t.media.title)}</${hb}>
<p class="intro">${h(t.media.intro)}</p>
${lcp ? `<p class="lcp">${h(lcp)}</p>
` : ''}<div class="tablewrap"><table class="data"><caption class="sr">${h(t.media.title)}</caption><thead><tr><th scope="col">${h(t.table.part)}</th><th scope="col" class="num">${h(t.media.files)}</th><th scope="col" class="num">${h(t.table.mainThread)}</th><th scope="col" class="num">${h(t.table.transfer)}</th></tr></thead><tbody>${mediaRows}</tbody></table></div>
</section>

`
    : '';

  const leftovers = report.leftovers.length
    ? `<div class="leftovers">${report.leftovers.map(l => leftoverCard(l, report, t, Number(hc.slice(1)))).join('')}</div>`
    : `<p class="intro">${h(t.noLeftovers)}</p>`;

  const profileTitle = panel
    ? `<h2 class="ptitle" id="${id('profile')}"><span id="${id('profile-name')}">${h(panel.title)}</span> <span class="pdetail">${h(panel.detail)}</span></h2>\n`
    : '';
  const body = `${profileTitle}<section class="summary" aria-labelledby="${label('verdict')}">
<div>
${combined ? '' : `<p class="site">${h(t.reportFor)} <strong>${h(site)}</strong></p>\n`}<${hv} id="${id('verdict')}" class="vt tone-${tone}">${icon(tone, 32)}<span>${h(t.verdict[report.verdict])}</span></${hv}>
<p class="lead">${h(t.shareSummary(share.piecesCount, formatPercent(share.piecesPercent, lang)))}</p>
<p class="why">${h(t.verdictLine[report.verdict])}</p>
${nextStep}
${warnings}
</div>
<dl class="metrics">${metrics}</dl>
</section>

<section class="block" aria-labelledby="${label('share-title')}">
<${hb} class="bt" id="${id('share-title')}">${h(t.shareTitle)}</${hb}>
<p class="intro">${h(t.shareIntro(formatMs(share.totalMs, lang), report.formFactor))}</p>
<div class="bar" aria-hidden="true">${bar}</div>
<ul class="share">${shareList}</ul>
</section>

<section class="block" aria-labelledby="${label('pieces-title')}">
<${hb} class="bt" id="${id('pieces-title')}">${h(t.piecesTitle)}</${hb}>
<p class="intro">${h(pieces.length ? t.piecesIntro : t.noPieces)}</p>
${piecesSection}
</section>

${impactSection}

<section class="block" aria-labelledby="${label('leftovers-title')}">
<${hb} class="bt" id="${id('leftovers-title')}">${h(t.leftoversTitle)}</${hb}>
<p class="intro">${h(t.leftoversIntro)}</p>
${leftovers}
</section>

${mediaSection}<section class="block" aria-labelledby="${label('other-title')}">
<${hb} class="bt" id="${id('other-title')}">${h(t.otherTitle)}</${hb}>
<p class="intro">${h(t.otherIntro)}</p>
<div class="tablewrap"><table class="data"><caption class="sr">${h(t.otherTitle)}</caption><thead><tr><th scope="col">${h(t.table.part)}</th><th scope="col" class="num">${h(t.table.mainThread)}</th><th scope="col" class="num">${h(t.table.transfer)}</th><th scope="col" class="num">${h(t.table.requests)}</th></tr></thead><tbody>${othersRows}</tbody></table></div>
</section>`;
  return panel ? `<section class="panel" id="panel-${panel.key}" aria-labelledby="${id('profile')}">\n${body}\n</section>` : body;
}

/** A page number with its rating in words, for a table cell. */
function numberCell(label: string, value: string, rating: Rating | undefined, t: Strings): string {
  const rated = rating ? `<span class="rate rate-${rating}">${icon(RATING_TONE[rating], 16)}${h(t.rating[rating])}</span>` : '';
  return `<td class="num" data-label="${h(label)}"><span class="ncell"><b>${value}</b>${rated}</span></td>`;
}

/**
 * The --app check: each page with and without the app, its weight, the weighted score, what the app
 * changes against the limit, then the notes. `level` as in the Theme Store check.
 */
function appCheckHtml(check: AppCheck, t: Strings, lang: Lang, level: 'h2' | 'h3'): string {
  const cols = t.appCheck.columns;
  const score = (v: number | null) => (v === null ? NONE : formatScore(v, lang));
  const change = (a: number | null, b: number | null) => {
    if (a === null || b === null) return NONE;
    const d = Math.round((a - b) * 10) / 10;
    return d < 0 ? `−${formatScore(-d, lang)}` : d > 0 ? `+${formatScore(d, lang)}` : '0';
  };
  const row = (label: string, weight: number, without: number | null, withIt: number | null, strong = false) => {
    const b = (s: string) => (strong ? `<b>${h(s)}</b>` : h(s));
    return `<tr><th scope="row">${b(label)}</th><td class="num" data-label="${h(cols.weight)}">${b(formatPercent(weight * 100, lang))}</td><td class="num" data-label="${h(cols.without)}">${b(score(without))}</td><td class="num" data-label="${h(cols.with)}">${b(score(withIt))}</td><td class="num" data-label="${h(cols.change)}">${b(change(withIt, without))}</td></tr>`;
  };
  const rows = APP_PAGE_KINDS.map(kind => {
    const page = check.pages.find(p => p.kind === kind);
    return row(t.pageKinds[kind], page?.weight ?? 0, page?.withoutApp ?? null, page?.withApp ?? null);
  }).join('');
  let result = '';
  if (check.change !== null) {
    const name = appName(check, t);
    const text = check.change < 0 ? t.appCheck.lowers(name, formatScore(-check.change, lang), score(check.withoutApp), score(check.withApp)) : t.appCheck.doesNotLower(name, score(check.withoutApp), score(check.withApp));
    const tone = check.passed ? 'good' : 'bad';
    result = `<p class="vsm tone-${tone} appresult">${icon(tone, 18)}<span>${h(text)}</span></p>`;
  }
  const {warnings, notes} = appCheckNotes(check, t);
  return `<section class="block" aria-labelledby="app-check-title">
<${level} class="bt" id="app-check-title">${h(t.appCheck.heading)}</${level}>
<p class="intro">${h(t.appCheck.intro)}</p>
${result}
<div class="tablewrap"><table class="data"><caption class="sr">${h(t.appCheck.heading)}</caption>
<thead><tr><th scope="col">${h(cols.page)}</th><th scope="col" class="num">${h(cols.weight)}</th><th scope="col" class="num">${h(cols.without)}</th><th scope="col" class="num">${h(cols.with)}</th><th scope="col" class="num">${h(cols.change)}</th></tr></thead>
<tbody>${rows}${row(t.appCheck.weighted, 1, check.withoutApp, check.withApp, true)}</tbody></table></div>
${warnings.map(w => `<p class="notice">${icon('warn')}<span>${h(w)}</span></p>`).join('')}
<div class="tsnotes">${notes.map(n => `<p>${h(n)}</p>`).join('')}</div>
</section>`;
}

/**
 * The --theme-store check: the score of each page and the average of each device against 60, then
 * the notes. `level` is the heading tag: h3 in the tab of every page, h2 after a single page.
 */
function themeStoreHtml(check: ThemeStoreCheck, t: Strings, lang: Lang, level: 'h2' | 'h3'): string {
  const cols = t.themeStore.columns;
  const rows = check.devices
    .map(d => {
      const cells = THEME_STORE_KINDS.map(kind => {
        const page = d.pages.find(p => p.kind === kind);
        const value = page?.score === null || !page ? NONE : formatScore(page.score, lang);
        return `<td class="num" data-label="${h(t.pageKinds[kind])}">${h(value)}</td>`;
      }).join('');
      const tone = d.passed === null ? 'warn' : d.passed ? 'good' : 'bad';
      const result = d.passed === null ? t.themeStore.result.none : d.passed ? t.themeStore.result.passed : t.themeStore.result.failed;
      return `<tr><th scope="row">${h(t.profileTitle[d.formFactor])}</th>${cells}<td class="num" data-label="${h(cols.average)}"><b>${h(d.average === null ? NONE : formatScore(d.average, lang))}</b></td><td data-label="${h(cols.result)}"><span class="vsm tone-${tone}">${icon(tone, 18)}<span>${h(result)}</span></span></td></tr>`;
    })
    .join('');
  const {warnings, notes} = themeStoreNotes(check, t);
  return `<section class="block" aria-labelledby="theme-store-title">
<${level} class="bt" id="theme-store-title">${h(t.themeStore.heading)}</${level}>
<p class="intro">${h(t.themeStore.intro)}</p>
<div class="tablewrap"><table class="data"><caption class="sr">${h(t.themeStore.heading)}</caption>
<thead><tr><th scope="col">${h(cols.device)}</th>${THEME_STORE_KINDS.map(k => `<th scope="col" class="num">${h(t.pageKinds[k])}</th>`).join('')}<th scope="col" class="num">${h(cols.average)}</th><th scope="col">${h(cols.result)}</th></tr></thead>
<tbody>${rows}</tbody></table></div>
${warnings.map(w => `<p class="notice">${icon('warn')}<span>${h(w)}</span></p>`).join('')}
<div class="tsnotes">${notes.map(n => `<p>${h(n)}</p>`).join('')}</div>
</section>`;
}

/**
 * The first tab with several pages: what to start with, then for each device the numbers of every
 * page and a map of every app and tag with its time and weight on each page.
 */
function overviewHtml(pages: Report[][], titles: string[], formFactors: FormFactor[], t: Strings): string {
  const first = pages[0]![0]!;
  const lang = first.lang;
  const several = formFactors.length > 1;
  // Short plain titles: the glossary explains each number under its full name.
  const cols = t.cli.numberColumns;

  // Where to start: the heaviest app or tag that is not light, on any page and device.
  let start: {text: string; ms: number} | undefined;
  for (const [i, group] of pages.entries()) {
    for (const r of group) {
      const p = r.pieces.filter(isPiece).find(x => x.grade && x.grade !== 'light');
      if (!p || (start && start.ms >= p.mainThreadMs)) continue;
      const amount = p.gradeReason === 'transfer' ? t.amountBytes(formatKB(p.transferBytes, lang)) : t.amountTime(formatMs(p.mainThreadMs, lang));
      const where = several ? `${titles[i]}, ${t.profile[r.formFactor]}` : titles[i]!;
      start = {text: t.pages.startWith(ownerLabel(p, r, t), amount, where), ms: p.mainThreadMs};
    }
  }

  const sections = formFactors.map(device => {
    const rows = pages.flatMap((group, i) => {
      const report = group.find(r => (r.formFactor ?? 'mobile') === device);
      return report ? [{title: titles[i]!, report}] : [];
    });
    const suffix = several ? ` (${t.profileTitle[device]})` : '';
    const key = `all-${device}`;

    const pageRows = rows
      .map(({title, report}) => {
        const m = report.metrics;
        const limits = METRIC_LIMITS[report.formFactor];
        const tone = VERDICT_TONE[report.verdict];
        const share = buildShare(report.pieces);
        return `<tr><th scope="row"><span class="pname">${h(title)}</span><small>${h(pagePath(report.finalUrl || report.url))}</small></th>
<td data-label="${h(t.pages.verdict)}"><span class="vcell"><span class="vsm tone-${tone}">${icon(tone, 18)}<span>${h(t.verdict[report.verdict])}</span></span><small>${h(t.cli.appsShare(formatPercent(share.piecesPercent, lang)))}</small></span></td>
${numberCell(cols.score, m.performanceScore === null ? NONE : `${m.performanceScore}<small>/100</small>`, m.performanceScore === null ? undefined : rateScore(m.performanceScore), t)}
${numberCell(cols.lcp, m.lcp === null ? NONE : h(formatMs(m.lcp, lang)), m.lcp === null ? undefined : rateBelow(m.lcp, limits.lcpMs), t)}
${numberCell(cols.tbt, m.tbt === null ? NONE : h(formatMs(m.tbt, lang)), m.tbt === null ? undefined : rateBelow(m.tbt, limits.tbtMs), t)}
${numberCell(cols.transfer, h(formatKB(report.totals.transferBytes, lang)), rateBelow(report.totals.transferBytes / 1024, limits.transferKB), t)}</tr>`;
      })
      .join('');
    const numbersTable = `<div class="tablewrap"><table class="data"><caption class="sr">${h(t.pages.numbersTitle + suffix)}</caption>
<thead><tr><th scope="col">${h(t.pages.page)}</th><th scope="col">${h(t.pages.verdict)}</th><th scope="col" class="num">${h(cols.score)}</th><th scope="col" class="num">${h(cols.lcp)}</th><th scope="col" class="num">${h(cols.tbt)}</th><th scope="col" class="num">${h(cols.transfer)}</th></tr></thead>
<tbody>${pageRows}</tbody></table></div>`;

    // Every app and tag, heaviest first; those light everywhere and under 1% of every page go in "more".
    const byId = rows.map(r => new Map(r.report.pieces.filter(isPiece).map(x => [x.id, x])));
    const maxOf = (id: string, key: 'mainThreadMs' | 'transferBytes') => Math.max(...byId.map(m => m.get(id)?.[key] ?? 0));
    const ids = [...new Set(rows.flatMap(r => r.report.pieces.filter(x => isPiece(x) && (x.mainThreadMs > 0 || x.transferBytes > 0)).map(x => x.id)))];
    ids.sort((a, b) => maxOf(b, 'mainThreadMs') - maxOf(a, 'mainThreadMs') || maxOf(b, 'transferBytes') - maxOf(a, 'transferBytes'));
    const totals = rows.map(r => buildShare(r.report.pieces).totalMs);
    const isMain = (id: string) => byId.some((m, i) => {
      const x = m.get(id);
      return x && ((x.grade && x.grade !== 'light') || (totals[i]! > 0 && x.mainThreadMs / totals[i]! >= MAIN_TABLE_SHARE));
    });
    const main = ids.filter(isMain);
    const minor = ids.filter(id => !main.includes(id));
    const mapRows = (list: string[]) =>
      list
        .map(id => {
          const at = byId.findIndex(m => m.has(id));
          const piece = byId[at]!.get(id)!;
          const cells = byId
            .map((m, i) => {
              const x = m.get(id);
              const label = h(rows[i]!.title);
              if (!x) return `<td class="num" data-label="${label}"><span class="muted" aria-hidden="true">${NONE}</span><span class="sr">${h(t.pages.notLoaded)}</span></td>`;
              return `<td class="num" data-label="${label}"><span class="mcell"><b>${h(formatMs(x.mainThreadMs, lang))}</b>${weightBadge(x.grade, t)}</span></td>`;
            })
            .join('');
          return `<tr><th scope="row"><span class="pname">${h(ownerLabel(piece, rows[at]!.report, t))}</span><small>${h(t.kind[piece.kind])}</small></th>${cells}<td class="num" data-label="${h(t.table.transfer)}">${h(formatKB(maxOf(id, 'transferBytes'), lang))}</td></tr>`;
        })
        .join('');
    const mapTable = (list: string[], caption: string) => `<div class="tablewrap"><table class="data map"><caption class="sr">${h(caption)}</caption>
<thead><tr><th scope="col">${h(t.table.piece)}</th>${rows.map(r => `<th scope="col" class="num">${h(r.title)}</th>`).join('')}<th scope="col" class="num">${h(t.table.transfer)}</th></tr></thead>
<tbody>${mapRows(list)}</tbody></table></div>`;
    const map = main.length
      ? `${mapTable(main, t.pages.mapTitle + suffix)}${minor.length ? `<details class="more"><summary>${h(t.morePieces(minor.length))}</summary>${mapTable(minor, t.morePieces(minor.length))}</details>` : ''}`
      : minor.length
        ? mapTable(minor, t.pages.mapTitle + suffix)
        : `<p class="intro">${h(t.noPieces)}</p>`;

    return `<section class="block" aria-labelledby="${key}-numbers">
<h3 class="bt" id="${key}-numbers">${h(t.pages.numbersTitle + suffix)}</h3>
${numbersTable}
</section>

<section class="block" aria-labelledby="${key}-map">
<h3 class="bt" id="${key}-map">${h(t.pages.mapTitle + suffix)}</h3>
<p class="intro">${h(t.pages.mapIntro)}</p>
${map}
</section>`;
  });

  const detail = `${t.pages.count(pages.length)}, ${t.cli.profiles(formFactors)}`;
  const themeCheck = pages.flat().find(r => r.themeStore)?.themeStore;
  const appCheck = pages.flat().find(r => r.builtForShopify)?.builtForShopify;
  return `<section class="panel" id="panel-all" aria-labelledby="all-title">
<h2 class="ptitle" id="all-title"><span>${h(t.pages.all)}</span> <span class="pdetail">${h(detail)}</span></h2>
<p class="intro">${h(t.pages.intro)}</p>
${start ? `<p class="next">${icon('arrow')}<span>${h(start.text)}</span></p>` : ''}
${themeCheck ? themeStoreHtml(themeCheck, t, lang, 'h3') : ''}
${appCheck ? appCheckHtml(appCheck, t, lang, 'h3') : ''}
${sections.join('\n\n')}
</section>`;
}

/**
 * The HTML report for one profile, or for several (mobile and desktop) with a tab for each.
 * Without JavaScript, and when printed, the profiles show one after the other.
 */
export function renderHtml(input: Report | Report[]): string {
  const pages = groupByPage(Array.isArray(input) ? input : [input]);
  const several = pages.length > 1;
  const reports = several ? pages.flat() : byProfile(input);
  const report = reports[0]!;
  const lang = report.lang;
  const t = strings(lang);
  const combined = reports.length > 1;
  const formFactors: FormFactor[] = (['mobile', 'desktop'] as const).filter(f => reports.some(r => (r.formFactor ?? 'mobile') === f));
  const site = host(report.finalUrl);
  const themeCheck = reports.find(r => r.themeStore)?.themeStore;
  const appCheck = reports.find(r => r.builtForShopify)?.builtForShopify;
  let rowId = 0;
  const next = () => ++rowId;

  // A tab for each panel: each profile of one page, or every page (and profile) after an overview.
  const tabList: {key: string; label: string}[] = [];
  let panels: string;
  if (several) {
    const titles = pageTitles(
      pages.map(g => ({kind: pageKind(g[0]!.url), url: g[0]!.url})),
      t,
    );
    tabList.push({key: 'all', label: t.pages.all});
    const pagePanels = pages.flatMap((group, i) =>
      group.map(r => {
        const ff = r.formFactor ?? 'mobile';
        const key = `page${i + 1}-${ff}`;
        const title = formFactors.length > 1 ? `${titles[i]} · ${t.profileTitle[ff]}` : titles[i]!;
        tabList.push({key, label: title});
        return panelHtml(r, {t, panel: {key, title, detail: `${host(r.finalUrl)}${pagePath(r.finalUrl || r.url)}`}, next});
      }),
    );
    panels = [overviewHtml(pages, titles, formFactors, t), ...pagePanels].join('\n\n');
  } else {
    panels = reports
      .map(r => {
        const ff = r.formFactor ?? 'mobile';
        if (combined) tabList.push({key: ff, label: t.profileTitle[ff]});
        return panelHtml(r, {t, panel: combined ? {key: ff, title: t.profileTitle[ff], detail: t.profileDetail[ff]} : undefined, next});
      })
      .join('\n\n');
  }
  const tabs = combined
    ? `<h1 class="title">${h(t.reportFor)} <strong>${h(site)}</strong></h1>
<div class="tabs" aria-label="${h(several ? t.pages.tabs : t.profileTabs)}" hidden>${tabList
        .map(x => `<button type="button" id="tab-${x.key}" aria-controls="panel-${x.key}">${h(x.label)}</button>`)
        .join('')}</div>
`
    : '';

  const glossary = t
    .glossary(glossaryNumbers(formFactors))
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
--good:#17603c;--good-bg:#d4e9dc;--warn:#6b4100;--warn-bg:#f3e2c2;--bad:#9c1b16;--bad-bg:#f6d8d5;
--raise:6px 6px 16px #a3aebf66,-6px -6px 16px #ffffffd9;--r:16px;--r-sm:8px;color-scheme:light}
*{box-sizing:border-box}
[hidden]{display:none!important}
html{background:var(--bg)}
body{margin:0;background:var(--bg);color:var(--ink-2);font:16px/1.6 "Instrument Sans",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--red-text);text-underline-offset:3px}a:hover{color:var(--red)}
:focus-visible{outline:3px solid var(--red);outline-offset:2px;border-radius:3px}
h1,h2,h3{color:var(--ink);font-weight:600;margin:0;line-height:1.2}
.skip{position:absolute;left:16px;top:-60px;background:var(--ink);color:#fff;padding:10px 16px;border-radius:var(--r-sm);z-index:2}.skip:focus{top:12px;color:#fff}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}
header.top{display:flex;justify-content:space-between;align-items:center;gap:12px 24px;flex-wrap:wrap;padding-top:28px;padding-bottom:28px}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none}
.brand span{font-weight:600;font-size:18px;letter-spacing:.2em;color:var(--ink)}
.measured{margin:0;font-size:14px;color:var(--ink-3)}
.summary{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:36px;align-items:start;background:var(--card);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--raise);padding:32px}
.site{margin:0 0 10px;font-size:16px;color:var(--ink-3)}.site strong{color:var(--ink);font-weight:600;overflow-wrap:anywhere}
.summary .vt{display:flex;align-items:center;gap:12px;font-size:clamp(30px,4.6vw,44px);margin:0 0 14px}
.summary .vt svg{flex:none}
.tone-good{color:var(--good)}.tone-warn{color:var(--warn)}.tone-bad{color:var(--bad)}
.summary .vt span{color:var(--ink)}
.title{font-size:20px;font-weight:500;color:var(--ink-3);margin:0 0 20px}.title strong{color:var(--ink);font-weight:600;overflow-wrap:anywhere}
.tabs{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 28px;border-bottom:1px solid var(--line-strong)}
.tabs button{font:inherit;font-size:17px;font-weight:600;color:var(--ink-3);background:none;border:0;border-bottom:3px solid transparent;margin-bottom:-1px;padding:10px 18px;cursor:pointer}
.tabs button:hover{color:var(--ink)}.tabs button[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--red)}
.ptitle{font-size:24px;margin:0 0 18px}.ptitle .pdetail{font-size:16px;font-weight:400;color:var(--ink-3)}
.panel:not([hidden])+.panel:not([hidden]){margin-top:80px}.panel:focus-visible{outline-offset:8px}
.lead{font-size:19px;line-height:1.5;color:var(--ink);margin:0 0 8px;max-width:52ch}
.why{font-size:15px;color:var(--ink-3);margin:0 0 16px;max-width:60ch}
.next{display:flex;gap:8px;align-items:flex-start;margin:0;font-weight:500;color:var(--ink)}.next svg{flex:none;color:var(--red);margin-top:4px}
.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0;background:var(--bg);border:1px solid var(--line);border-radius:var(--r-sm)}
.metric{padding:16px 18px}.metric:nth-child(odd){border-right:1px solid var(--line)}.metric:nth-child(n+3){border-top:1px solid var(--line)}
.metric dt{font-size:14px;color:var(--ink-2);line-height:1.35}.metric .hint{color:var(--ink-3);white-space:nowrap}
.metric dd{margin:6px 0 0;display:flex;flex-direction:column;gap:4px}
.metric b{font-size:26px;font-weight:600;color:var(--ink);line-height:1.1;font-variant-numeric:tabular-nums}.metric b small{font-size:15px;font-weight:500;color:var(--ink-3)}
.rate{display:inline-flex;align-items:center;gap:6px;font-size:14px;font-weight:500}.rate-good{color:var(--good)}.rate-average{color:var(--warn)}.rate-poor{color:var(--bad)}
.notice{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:var(--r-sm);background:var(--warn-bg);border:1px solid #d9b27a;color:var(--warn);font-size:15px;margin:14px 0 0}.notice svg{flex:none;margin-top:2px}
section.block{margin-top:56px}
h2,.bt{font-size:26px;margin-bottom:6px}
.intro{margin:0 0 18px;max-width:70ch;color:var(--ink-2)}
.lcp{margin:0 0 18px;max-width:70ch;color:var(--ink);font-weight:500}
.muted{color:var(--ink-3)}
.tsnotes{margin-top:18px;max-width:70ch}.tsnotes p{margin:0 0 8px}.vsm.appresult{display:flex;align-items:flex-start;white-space:normal;margin:0 0 16px;max-width:70ch}.vsm.appresult svg{margin-top:2px}
.bar{display:flex;gap:3px;height:28px;border-radius:var(--r-sm);overflow:hidden;margin:4px 0 18px}
.bar span{min-width:4px}
.share{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 32px}
.share li{display:grid;grid-template-columns:14px minmax(0,1fr) auto auto;gap:12px;align-items:center;padding:7px 0}
.share .apps .sname{font-weight:600;color:var(--ink)}
.sw{width:14px;height:14px;border-radius:3px;border:1px solid #00000026}
.spct{font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}.sms{color:var(--ink-3);font-variant-numeric:tabular-nums;min-width:4.5em;text-align:right}
.tablewrap{background:var(--card);border:1px solid var(--line);border-radius:var(--r);overflow-x:auto}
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
.weight{display:inline-flex;align-items:center;gap:8px;padding:4px 10px;border-radius:999px;font-size:14px;font-weight:500;white-space:nowrap;border:1px solid transparent}
.urls .meta{align-items:center}.urls .weight{gap:6px;padding:1px 8px;font-size:13px}.urls .meter i{width:4px;height:10px}
.meter{display:inline-flex;gap:2px}.meter i{display:block;width:5px;height:12px;border-radius:1px;background:currentColor;opacity:.22}.meter i.on{opacity:1}
.w-very-heavy{background:var(--bad-bg);color:var(--bad);border-color:#e0a7a2}.w-heavy{color:var(--bad);border-color:#d68d87}.w-a-bit-heavy{color:var(--warn);border-color:#d9b27a}.w-light{color:var(--good);border-color:#a9cdb8}
.vcell{display:flex;flex-direction:column;gap:2px}.vsm{display:inline-flex;align-items:center;gap:8px;white-space:nowrap}.vsm svg{flex:none}.vsm span{color:var(--ink);font-weight:600}
.ncell{display:inline-flex;flex-direction:column;align-items:flex-end;gap:2px}.ncell b,.data td>b{font-weight:600;color:var(--ink)}.ncell b small{display:inline;font-size:13px;font-weight:500}
.mcell{display:inline-flex;align-items:center;justify-content:flex-end;gap:10px}.mcell b{font-weight:600;color:var(--ink)}
.gain{font-weight:600;color:var(--good)}.gain.noise{font-weight:500;color:var(--ink-3)}
.files-row td{background:var(--sunken);padding:4px 16px 16px}
.how{font-size:14px;margin:10px 0 6px}.how b{color:var(--ink)}
.patterns{font-size:13px;margin:6px 0 8px}.patterns code{color:var(--ink-3);overflow-wrap:anywhere}
.urls{list-style:none;margin:0;padding:0;font-size:14px}
.urls li{display:flex;flex-direction:column;padding:7px 0;border-bottom:1px dashed var(--line-strong)}.urls li:last-child{border-bottom:0}.urls li b{color:var(--ink)}
.u{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px;color:var(--ink);overflow-wrap:anywhere}
.meta{display:flex;flex-wrap:wrap;gap:2px 14px;color:var(--ink-3);font-size:13px}
.status.bad{color:var(--bad);font-weight:600}
.more{margin-top:12px}
.more>summary{display:inline-block;padding:10px 0;cursor:pointer;color:var(--red-text);font-weight:500;text-decoration:underline;text-underline-offset:3px}
.more>summary::marker{color:var(--red-text)}
.more .tablewrap{margin-top:8px}
.itable .noise td{color:var(--ink-3)}.itable tbody td{color:var(--good);font-weight:600}.itable .noise td{font-weight:500;color:var(--ink-3)}
.leftovers{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:20px;align-items:start}
.leftover{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:22px}.leftover .lt{font-size:17px;display:flex;gap:10px;align-items:flex-start}.leftover .lt svg{color:var(--warn);flex:none;margin-top:3px}
.leftover p{font-size:15px;margin:8px 0 12px}
.glossary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 48px;margin:8px 0 0;max-width:1000px}
.glossary dt{font-weight:600;color:var(--ink)}.glossary dd{margin:4px 0 0;font-size:15px}
.method p{max-width:75ch;font-size:15px;margin:0 0 12px}
.foot{margin-top:56px;padding:24px 0 48px;border-top:1px solid var(--line);display:grid;gap:8px;font-size:14px;color:var(--ink-3)}
.foot p{margin:0;max-width:90ch}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (max-width:1040px){.data th,.data td{padding:12px}}
@media (max-width:900px){.summary{grid-template-columns:1fr}.share,.glossary{grid-template-columns:1fr}}
@media screen and (max-width:900px){
.data thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.data,.data tbody,.data tr,.data th,.data td{display:block;width:100%}
.data tbody tr{padding:12px 16px;border-bottom:1px solid var(--line)}.data tbody tr:last-child{border-bottom:0}
.data tbody th,.data td{border:0;padding:4px 0;min-width:0}
.data td{display:flex;justify-content:space-between;align-items:center;gap:12px;text-align:right}
.data td::before{content:attr(data-label);color:var(--ink-3);font-size:14px;text-align:left;white-space:normal}
.data .files-row{padding:0 16px 12px}.data .files-row td{display:block;text-align:left;padding:4px 12px 12px;border-radius:var(--r-sm)}.data .files-row td::before{content:none}
}
@media (max-width:760px){.wrap{padding:0 16px}.summary{padding:20px}h2,.bt{font-size:23px}.lead{font-size:18px}.metric b{font-size:22px}}
@media print{.summary{box-shadow:none}.files,.skip,.more,.tabs{display:none!important}.panel[hidden]{display:block!important}.panel+.panel{margin-top:0;break-before:page}body{background:#fff}html{background:#fff}
.summary,.tablewrap,.leftover{background:#fff}.tablewrap{overflow:visible}
.data{font-size:12px}.data th,.data td{padding:6px 8px}.data thead th{font-size:11px}.data tbody th{min-width:0}.data small{font-size:11px}
.data tr,.leftover,.metric{break-inside:avoid}h2,h3,h4{break-after:avoid}}
</style>
<noscript><style>.files{display:none}tr.files-row[hidden]{display:table-row!important}</style></noscript>
</head>
<body>
<a class="skip" href="#main">${h(t.skipLink)}</a>
<header class="top wrap">
<a class="brand" href="${REPO_URL}">${CROWN}<span>GAMBIT</span></a>
<p class="measured">${h(t.measured(formatDate(report.fetchTime, lang), report.tool.lighthouseVersion, formFactors))}</p>
</header>
<main id="main" class="wrap">

${tabs}${panels}
${!several && themeCheck ? themeStoreHtml(themeCheck, t, lang, 'h2') : ''}
${!several && appCheck ? appCheckHtml(appCheck, t, lang, 'h2') : ''}

<section class="block" aria-labelledby="glossary-title">
<h2 id="glossary-title">${h(t.glossaryTitle)}</h2>
<dl class="glossary">${glossary}</dl>
</section>

<section class="block method" aria-labelledby="method-title">
<h2 id="method-title">${h(t.methodTitle)}</h2>
${t.method(formFactors).map(p => `<p>${h(p)}</p>`).join('')}
</section>

</main>
<footer class="wrap"><div class="foot">
<p>${h(t.madeBy(report.tool.version))} <a href="${REPO_URL}">${h(REPO_URL.replace('https://', ''))}</a></p>
<p>${h(t.disclaimer)}</p>
</div></footer>
<script>
var tabs=document.querySelector('.tabs');
if(tabs){
var btns=[].slice.call(tabs.querySelectorAll('button'));
var select=function(b,focus){btns.forEach(function(x){var on=x===b;x.setAttribute('aria-selected',String(on));x.tabIndex=on?0:-1;document.getElementById(x.getAttribute('aria-controls')).hidden=!on;});if(focus)b.focus();};
tabs.setAttribute('role','tablist');tabs.hidden=false;
btns.forEach(function(b,i){
b.setAttribute('role','tab');
var panel=document.getElementById(b.getAttribute('aria-controls'));panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',b.id);panel.tabIndex=0;
b.addEventListener('click',function(){select(b,false);});
b.addEventListener('keydown',function(e){var n=btns.length,j=e.key==='ArrowRight'?(i+1)%n:e.key==='ArrowLeft'?(i+n-1)%n:e.key==='Home'?0:e.key==='End'?n-1:-1;if(j>=0){e.preventDefault();select(btns[j],true);}});
});
select(btns[0],false);
}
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
