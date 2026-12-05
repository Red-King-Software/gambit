/**
 * Several pages of one store in a run. Many apps only load on some pages (reviews and upsells on
 * product pages, filters on collections), so the home page alone misses them.
 *
 * With `discover`, Gambit measures the address it is given, then follows the store's own links:
 * the first collection it links to, and the first product on that collection. Links come from the
 * HTML Lighthouse already loaded, so finding them costs no extra request. This module has no
 * Lighthouse in it: the reports and the progress use it too. `runPages` (gambit.ts) measures.
 */
import type {Strings} from './i18n.js';
import type {FormFactor, Report} from './types.js';

export type PageKind = 'home' | 'collection' | 'product' | 'other';

/** A page to measure: its address, or only its kind when Gambit has to find it. */
export interface PlannedPage {
  kind: PageKind;
  url?: string;
}

// Shopify Markets can put the language and country first: /fr, /en-us, /es-mx.
const LOCALE = '(?:/[a-z]{2}(?:-[a-z]{2})?)?';
const HOME_PATH = new RegExp(`^${LOCALE}/?$`, 'i');
const COLLECTION_PATH = new RegExp(`^(${LOCALE})/collections/([^/]+)/?$`, 'i');
const PRODUCT_PATH = new RegExp(`^(${LOCALE})(?:/collections/[^/]+)?/products/([^/]+)/?$`, 'i');
/** Collection pages that only filter by vendor or type, not real collections. */
const NOT_COLLECTIONS = new Set(['vendors', 'types']);
// Each alternative starts with a different quote and has no repeat inside a repeat.
const HREF = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const MAIN = /<main[\s>]|\bid\s*=\s*["']MainContent["']/i;
const GIFT_CARD = /gift-?card/i;

const hostOf = (url: URL) => url.hostname.replace(/^www\./i, '').toLowerCase();

/** `example.com` → `https://example.com/` */
export function normalizeStoreUrl(input: string): string {
  const trimmed = input.trim();
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const url = new URL(withProtocol);
  if (!/^https?:$/.test(url.protocol)) throw new Error(`Not a web address: ${input}`);
  return url.href;
}

/** What a store address is, from its path: the home page, a collection, a product or another page. */
export function pageKind(url: string): PageKind {
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    return 'other';
  }
  if (HOME_PATH.test(path)) return 'home';
  if (PRODUCT_PATH.test(path)) return 'product';
  const collection = COLLECTION_PATH.exec(path);
  if (collection && !NOT_COLLECTIONS.has(collection[2]!.toLowerCase())) return 'collection';
  return 'other';
}

/**
 * Collection and product pages the HTML links to on the same store, in the order they appear,
 * those inside `<main>` first: header menus come before the page content. Products keep their
 * plain address (`/products/<handle>`), without the collection, the variant or anything after `?`.
 */
export function findPageLinks(html: string, pageUrl: string): {collections: string[]; products: string[]} {
  let base: URL;
  try {
    base = new URL(pageUrl);
  } catch {
    return {collections: [], products: []};
  }
  const host = hostOf(base);
  const main = MAIN.exec(html)?.index ?? 0;
  const found: {at: number; kind: 'collection' | 'product'; url: string}[] = [];
  for (const match of html.matchAll(HREF)) {
    const href = (match[1] ?? match[2] ?? '').replace(/&amp;/g, '&').trim();
    if (!href || href.startsWith('#')) continue;
    let u: URL;
    try {
      u = new URL(href, base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol) || hostOf(u) !== host) continue;
    const product = PRODUCT_PATH.exec(u.pathname);
    const collection = product ? null : COLLECTION_PATH.exec(u.pathname);
    const handle = (product ?? collection)?.[2];
    // Real handles are letters, digits and dashes: a dot means a file (`.js`, `.json`, `.xml`).
    if (!handle || handle.includes('.')) continue;
    if (collection && NOT_COLLECTIONS.has(handle.toLowerCase())) continue;
    const path = product ? `${product[1]}/products/${handle}` : `${collection![1]}/collections/${handle}`;
    found.push({at: match.index, kind: product ? 'product' : 'collection', url: `${u.origin}${path}`});
  }
  const inMain = (x: {at: number}) => (x.at >= main ? 0 : 1);
  const ordered = found.map((x, i) => ({...x, i})).sort((a, b) => inMain(a) - inMain(b) || a.i - b.i);
  const unique = (kind: 'collection' | 'product') => [...new Set(ordered.filter(x => x.kind === kind).map(x => x.url))];
  // Gift cards are products, but rarely load the apps of the other products.
  const products = unique('product');
  return {collections: unique('collection'), products: [...products.filter(p => !GIFT_CARD.test(p)), ...products.filter(p => GIFT_CARD.test(p))]};
}

/**
 * The pages to measure. With `discover`, the address given and then a collection and a product
 * found on the store (unless the address already is one). Otherwise each address given, once.
 */
export function planPages(inputs: string[], discover: boolean): PlannedPage[] {
  const urls = [...new Set(inputs.map(normalizeStoreUrl))];
  const plan: PlannedPage[] = urls.map(url => ({kind: pageKind(url), url}));
  if (!discover) return plan;
  const first = plan[0]!;
  return [first, ...(['collection', 'product'] as const).filter(kind => kind !== first.kind).map(kind => ({kind}))];
}

/** The store address of each page must be the same, `www.` or not. Returns the first one that is not. */
export function otherStore(urls: string[]): string | undefined {
  const hosts = urls.map(u => hostOf(new URL(normalizeStoreUrl(u))));
  const i = hosts.findIndex(h => h !== hosts[0]);
  return i < 0 ? undefined : urls[i];
}

/** Names for the pages, in the report language: "Product 1" and "Product 2" when two share a kind. */
export function pageTitles(pages: {kind: PageKind; url?: string}[], t: Strings): string[] {
  const names = pages.map(p => (p.kind === 'other' ? pagePath(p.url ?? '') : t.pageKinds[p.kind]));
  const count = (name: string) => names.filter(n => n === name).length;
  const seen = new Map<string, number>();
  return names.map(name => {
    if (count(name) === 1) return name;
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return `${name} ${n}`;
  });
}

/** `/collections/coffee`, readable: escapes turned back into letters. */
export function pagePath(url: string): string {
  try {
    const path = new URL(url).pathname;
    try {
      return decodeURIComponent(path);
    } catch {
      return path;
    }
  } catch {
    return url;
  }
}

/** Reports grouped by page, in the order measured; mobile before desktop in each group. */
export function groupByPage(reports: Report[]): Report[][] {
  const groups = new Map<string, Report[]>();
  for (const r of reports) {
    const key = r.url;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const order: Record<FormFactor, number> = {mobile: 0, desktop: 1};
  return [...groups.values()].map(list => list.sort((a, b) => order[a.formFactor ?? 'mobile'] - order[b.formFactor ?? 'mobile']));
}

/** The HTML of a page measured, where the next pages are looked for. */
export interface MeasuredPage {
  html: string;
  finalUrl: string;
}

/**
 * A page of `kind` linked from the pages measured so far, latest first (a product from the
 * collection before one from the home page). Without any collection link, `/collections/all`,
 * which every Shopify store has unless it was removed.
 */
export function findPage(kind: PageKind, measured: MeasuredPage[], taken: Set<string>): string | undefined {
  for (const page of [...measured].reverse()) {
    const links = findPageLinks(page.html, page.finalUrl);
    const list = kind === 'collection' ? links.collections : kind === 'product' ? links.products : [];
    const url = list.find(u => !taken.has(u));
    if (url) return url;
  }
  if (kind === 'collection' && measured[0]) {
    const all = new URL('/collections/all', measured[0].finalUrl).href;
    if (!taken.has(all)) return all;
  }
  return undefined;
}
