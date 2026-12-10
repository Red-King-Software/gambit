/**
 * Turns one Lighthouse run into Gambit's pieces (apps, tags and the rest of the page), their
 * weights, the verdict and the leftovers.
 */
import {appIdForHandle, createClassifier, domainLabel, nameTokens, prettifyHandle, unwrapProxy} from './attribute/classify.js';
import {parsePage} from './attribute/html.js';
import {inlineScripts, isShopifyScript, pastedBy, pasteOwners, scriptAt, type InlineScript} from './attribute/inline.js';
import {pixelAccountIds, pixelOwner} from './attribute/pixels.js';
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

/** A name for a pasted script in the list of files: its id, or its place among the page's scripts. */
function scriptName(s: InlineScript, scripts: InlineScript[]): string {
  const id = /\bid\s*=\s*["']?([^"'\s>]+)/i.exec(s.tag)?.[1];
  return id ? encodeURIComponent(id) : `script-${scripts.indexOf(s) + 1}`;
}

function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}

/** The inline scripts Shopify prints in the page, as [start, end) offsets of their code. */
export function shopifyScripts(html: string): [number, number][] {
  return inlineScripts(html)
    .filter(s => isShopifyScript(html, s))
    .map(s => [s.start, s.end]);
}

/** Words of the store's own name: its domains and its myshopify handle. */
function storeWords(urls: string[], shop: string | undefined): Set<string> {
  const words = new Set<string>();
  for (const text of [...urls.map(domainLabel), shop?.replace(/\.myshopify\.com$/i, '') ?? '']) {
    for (const w of nameTokens(text)) words.add(w);
    const compact = text.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (compact.length >= 5) words.add(compact);
  }
  return words;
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
  // Shopify; code that names one app or tag found on the page, to it (src/attribute/inline.ts);
  // the rest, to the page.
  if (run.inline.length) {
    const starts = lineStarts(run.html);
    const scripts = inlineScripts(run.html);
    const blockOwner = (b: (typeof facts.appBlocks)[number]): Attribution => ({id: appIdForHandle(b.handle), kind: 'app', name: prettifyHandle(b.handle), evidence: 'app-block'});
    const owners = pasteOwners(
      [...pieces.values()].map(p => ({id: p.id, kind: p.kind, name: p.name, evidence: p.evidence[0]!})),
      facts.appBlocks,
      run.html,
      storeWords([run.finalUrl, run.documentUrl], facts.shop),
      blockOwner,
    );
    const ownerOf = (url: string) => classifier.classify(url)?.id;
    const decided = new Map<InlineScript, Attribution>();
    const page: Attribution = {id: 'page', kind: 'page', name: 'Page', evidence: 'document'};
    for (const slice of run.inline) {
      const offset = (starts[slice.line - 1] ?? Number.POSITIVE_INFINITY) + Math.max(0, slice.column - 1);
      const block = facts.appBlocks.find(b => offset >= b.range[0] && offset < b.range[1]);
      const script = block ? undefined : scriptAt(scripts, offset);
      let a: Attribution;
      if (block) a = blockOwner(block);
      else if (!script) a = page;
      else {
        if (!decided.has(script)) {
          decided.set(
            script,
            isShopifyScript(run.html, script)
              ? {id: 'shopify', kind: 'shopify', name: 'Shopify', evidence: 'shopify'}
              : (pastedBy(run.html, script, owners, run.documentUrl, ownerOf) ?? page),
          );
        }
        a = decided.get(script)!;
      }
      const p = pieceFor(a);
      p.mainThreadMs += slice.ms;
      if (block) urlEntry(p, `${run.documentUrl}#inline-${block.handle}`, a).mainThreadMs += slice.ms;
      else if (a.evidence === 'pasted-code') urlEntry(p, `${run.documentUrl}#pasted-${scriptName(script!, scripts)}`, a).mainThreadMs += slice.ms;
    }
  }

  // App pixels take the name of the app or tag whose requests carry an ID from their settings
  // (src/attribute/pixels.ts). They stay apart: the evidence is weaker than a block or a request.
  const accountIds = pixelAccountIds(run.html);
  for (const p of pieces.values()) {
    if (p.kind !== 'app' || !p.id.startsWith('pixel:')) continue;
    const ids = accountIds.get(p.id.slice('pixel:'.length));
    const owner = ids && pixelOwner(ids, run.records, run.documentUrl, r => classifier.classify(r.url, r));
    if (!owner) continue;
    p.name = `Pixel · ${pieces.get(owner.id)?.name ?? owner.name}`;
    p.evidence.push('config-id');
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
