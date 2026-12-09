/**
 * Turns one Lighthouse run into Gambit's pieces (apps, tags and the rest of the page), their
 * weights, the verdict and the leftovers.
 */
import {appIdForHandle, createClassifier, prettifyHandle, unwrapProxy} from './attribute/classify.js';
import {parsePage} from './attribute/html.js';
import {gradePiece, isPiece, splitTime, verdict} from './grade.js';
import {findLeftovers} from './leftovers.js';
import {themeAndMedia, type LcpInput} from './media.js';
import type {Attribution, Leftover, NetRecord, PageFacts, Piece, ThemeAndMedia, Totals, Verdict} from './types.js';

/** What analyze() needs from a Lighthouse run (a subset of RunData, easy to build in tests). */
export interface RunInput {
  finalUrl: string;
  documentUrl: string;
  html: string;
  records: NetRecord[];
  mainThreadByUrl: Map<string, number>;
  inline: {line: number; column: number; ms: number}[];
  /** The Largest Contentful Paint element, if Lighthouse found one. */
  lcp?: LcpInput;
}

export interface Analysis {
  facts: PageFacts;
  pieces: Piece[];
  leftovers: Leftover[];
  verdict: Verdict;
  totals: Totals;
  themeAndMedia: ThemeAndMedia;
}

/** Report order: apps and tags first, then the theme, the page, Shopify, content and the browser. */
const KIND_ORDER: Record<Piece['kind'], number> = {app: 0, tag: 0, theme: 1, page: 2, shopify: 3, content: 4, browser: 5};

function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}

/** Shopify marks the scripts it prints: `<script data-source-attribution="shopify.dynamic_checkout...">`. */
const SHOPIFY_SCRIPT = /\bdata-source-attribution\s*=\s*["']?shopify\./i;
/** The loader of Shopify's web pixels manager, printed without a mark. */
const WPM_LOADER = /\bvar\s+wpmLoader\s*=/;

/**
 * The inline scripts Shopify prints in the page, as [start, end) offsets of their code. One pass
 * from each `<script` to its `</script`, so a `<script` written inside code does not count.
 */
export function shopifyScripts(html: string): [number, number][] {
  const lower = html.toLowerCase();
  const found: [number, number][] = [];
  let at = 0;
  for (;;) {
    const open = lower.indexOf('<script', at);
    if (open < 0) break;
    const tagEnd = lower.indexOf('>', open);
    if (tagEnd < 0) break;
    const close = lower.indexOf('</script', tagEnd);
    const end = close < 0 ? html.length : close;
    if (/[\s>/]/.test(lower.charAt(open + 7))) {
      if (SHOPIFY_SCRIPT.test(html.slice(open, tagEnd + 1)) || WPM_LOADER.test(html.slice(tagEnd + 1, end))) found.push([tagEnd + 1, end]);
    }
    if (close < 0) break;
    at = close + 8;
  }
  return found;
}

/** Blocking pattern for one URL of a piece, used by --impact. */
export function patternFor(url: string, attribution: Attribution, storeHosts: Set<string>): string | undefined {
  if (attribution.blockPattern) return attribution.blockPattern;
  const proxied = /^https?:\/\/cdn\.shopify\.com\/proxy\/([0-9a-f]{16,})\//i.exec(url);
  if (proxied) return `*cdn.shopify.com/proxy/${proxied[1]}/*`;
  let host: string;
  try {
    host = new URL(unwrapProxy(url)).hostname;
  } catch {
    return undefined;
  }
  if (storeHosts.has(host) || /(^|\.)shopify(cdn|svc|cloud)?\.com$|(^|\.)myshopify\.com$/i.test(host)) return undefined;
  return `*://${host}/*`;
}

export function analyze(run: RunInput): Analysis {
  const facts = parsePage(run.html, run.documentUrl);
  const classifier = createClassifier({pageUrl: run.finalUrl, documentUrl: run.documentUrl, facts, records: run.records});
  const storeHosts = new Set<string>();
  for (const u of [run.finalUrl, run.documentUrl]) {
    try {
      const h = new URL(u).hostname;
      storeHosts.add(h);
      storeHosts.add(h.startsWith('www.') ? h.slice(4) : `www.${h}`);
    } catch {
      /* ignore */
    }
  }

  const pieces = new Map<string, Piece>();
  const pieceFor = (a: Attribution): Piece => {
    let p = pieces.get(a.id);
    if (!p) {
      p = {
        id: a.id,
        kind: a.kind,
        name: a.kind === 'theme' && facts.theme?.schemaName ? `Theme · ${facts.theme.schemaName}` : a.name,
        evidence: [],
        mainThreadMs: 0,
        transferBytes: 0,
        requests: 0,
        failedRequests: 0,
        blockPatterns: [],
        urls: [],
      };
      pieces.set(a.id, p);
    }
    if (!p.evidence.includes(a.evidence)) p.evidence.push(a.evidence);
    return p;
  };
  const urlEntry = (p: Piece, url: string, a: Attribution, rec?: NetRecord) => {
    let e = p.urls.find(u => u.url === url);
    if (!e) {
      e = {url, resourceType: rec?.resourceType ?? 'Other', statusCode: rec?.statusCode ?? 0, transferBytes: 0, mainThreadMs: 0, evidence: a.evidence};
      p.urls.push(e);
    }
    return e;
  };

  // Network: bytes and requests.
  let totalBytes = 0;
  for (const rec of run.records) {
    const a = classifier.classify(rec.url, rec);
    if (!a) continue;
    const p = pieceFor(a);
    p.transferBytes += rec.transferSize;
    p.requests += 1;
    if (rec.statusCode >= 400) p.failedRequests += 1;
    totalBytes += rec.transferSize;
    urlEntry(p, rec.url, a, rec).transferBytes += rec.transferSize;
    if (isPiece(p)) {
      const pattern = patternFor(rec.url, a, storeHosts);
      if (pattern && !p.blockPatterns.includes(pattern)) p.blockPatterns.push(pattern);
    }
  }

  // Main thread: time by URL.
  const recordByUrl = new Map(run.records.map(r => [r.url, r] as const));
  for (const [url, ms] of run.mainThreadByUrl) {
    const a = classifier.classify(url);
    if (!a) continue;
    const p = pieceFor(a);
    p.mainThreadMs += ms;
    urlEntry(p, url, a, recordByUrl.get(url)).mainThreadMs += ms;
  }

  // Inline scripts: inside an app block they belong to that app; the ones Shopify prints, to
  // Shopify; the rest, to the page.
  if (run.inline.length) {
    const starts = lineStarts(run.html);
    const shopifyCode = shopifyScripts(run.html);
    for (const slice of run.inline) {
      const offset = (starts[slice.line - 1] ?? Number.POSITIVE_INFINITY) + Math.max(0, slice.column - 1);
      const block = facts.appBlocks.find(b => offset >= b.range[0] && offset < b.range[1]);
      const a: Attribution = block
        ? {id: appIdForHandle(block.handle), kind: 'app', name: prettifyHandle(block.handle), evidence: 'app-block'}
        : shopifyCode.some(([start, end]) => offset >= start && offset < end)
          ? {id: 'shopify', kind: 'shopify', name: 'Shopify', evidence: 'shopify'}
          : {id: 'page', kind: 'page', name: 'Page', evidence: 'document'};
      const p = pieceFor(a);
      p.mainThreadMs += slice.ms;
      if (block) urlEntry(p, `${run.documentUrl}#inline-${block.handle}`, a).mainThreadMs += slice.ms;
    }
  }

  // Apps found in the HTML but with nothing measured are still listed, at zero.
  for (const block of facts.appBlocks) {
    pieceFor({id: appIdForHandle(block.handle), kind: 'app', name: prettifyHandle(block.handle), evidence: 'app-block'});
  }

  const list = [...pieces.values()].sort(
    (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || b.mainThreadMs - a.mainThreadMs || b.transferBytes - a.transferBytes,
  );
  for (const p of list) {
    p.urls.sort((a, b) => b.mainThreadMs - a.mainThreadMs || b.transferBytes - a.transferBytes);
    if (isPiece(p)) {
      const g = gradePiece(p);
      p.grade = g.grade;
      if (g.reason) p.gradeReason = g.reason;
    }
  }

  const ownerOf = (url: string) => {
    const a = classifier.classify(url);
    return a ? pieces.get(a.id) : undefined;
  };
  const leftovers = findLeftovers(run.records, ownerOf);

  return {
    facts,
    pieces: list,
    leftovers,
    verdict: verdict(list),
    totals: {
      mainThreadMs: list.reduce((a, p) => a + p.mainThreadMs, 0),
      transferBytes: totalBytes,
      requests: run.records.length,
      appsPercent: splitTime(list).appsPercent,
    },
    themeAndMedia: themeAndMedia(list, run.lcp, ownerOf),
  };
}
