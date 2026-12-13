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
/** Gift cards and gift codes: product pages that rarely load the apps of the other products. */
const GIFT_CARD = /(?:^|-)(?:e-?gift|giftcard|gift-?(?:card|code|certificate|voucher))s?(?:-|$)/i;
// A store path written in a script or in JSON (`"url":"\/products\/mug"`), once `\/` is undone.
const MENTION = /\/(?:products|collections)\/[a-z0-9][a-z0-9-]*/gi;
const MENTION_LOCALE = /\/[a-z]{2}(?:-[a-z]{2})?$/i;
const HOST_NAME = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
/** Characters that can come right before a path in code or JSON, and right after it. */
const OPENS = new Set(['', '"', "'", '`', '(', '=', ':', ',', '[', '>', ' ', '\n', '\t']);
const CLOSES = /^(?:$|["'`?#/\s<)\],}&\\])/;
/** Enough to find a page; a page cannot make the search slow by repeating paths. */
const MAX_MENTIONS = 5000;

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

/** A gift card or gift code product: it rarely loads the apps of the other products. */
export function isGiftCard(url: string): boolean {
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    return false;
  }
  const handle = PRODUCT_PATH.exec(path)?.[2];
  return handle ? GIFT_CARD.test(handle) : false;
}

/**
 * Store paths written in the page's scripts and JSON rather than in links: stores whose product
 * grid is drawn by a script (search and filter apps) often link to no product in the HTML.
 */
function mentionedHrefs(html: string): string[] {
  const text = html.split('\\/').join('/');
  const hrefs: string[] = [];
  let count = 0;
  for (const match of text.matchAll(MENTION)) {
    if (++count > MAX_MENTIONS) break;
    const end = match.index + match[0].length;
    if (!CLOSES.test(text.slice(end, end + 1))) continue;
    // Before the path: an optional store address (`https://store.com`, `//store.com`), then an
    // optional market prefix (`/fr`), then a quote or another character that opens a value.
    let before = text.slice(Math.max(0, match.index - 100), match.index);
    const locale = MENTION_LOCALE.exec(before.slice(-6))?.[0] ?? '';
    before = before.slice(0, before.length - locale.length);
    let origin = '';
    const slashes = before.lastIndexOf('//');
    if (slashes >= 0 && HOST_NAME.test(before.slice(slashes + 2))) {
      origin = `https:${before.slice(slashes)}`;
      before = before.slice(0, slashes).replace(/https?:$/i, '');
    }
    if (!OPENS.has(before.slice(-1))) continue;
    hrefs.push(`${origin}${locale}${match[0]}`);
  }
  return hrefs;
}

/**
 * Collection and product pages the HTML links to on the same store, in the order they appear,
 * those inside `<main>` first: header menus come before the page content. Then the store paths in
 * its scripts and JSON. Products keep their plain address (`/products/<handle>`), without the
 * collection, the variant or anything after `?`; gift cards come last.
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
  const found: {rank: number; kind: 'collection' | 'product'; url: string}[] = [];
  const add = (raw: string, rank: number) => {
    const href = raw.replace(/&amp;/g, '&').trim();
    if (!href || href.startsWith('#')) return;
    let u: URL;
    try {
      u = new URL(href, base);
    } catch {
      return;
    }
    if (!/^https?:$/.test(u.protocol) || hostOf(u) !== host) return;
    const product = PRODUCT_PATH.exec(u.pathname);
    const collection = product ? null : COLLECTION_PATH.exec(u.pathname);
    const handle = (product ?? collection)?.[2];
    // Real handles are letters, digits and dashes: a dot means a file (`.js`, `.json`, `.xml`).
    if (!handle || handle.includes('.')) return;
    if (collection && NOT_COLLECTIONS.has(handle.toLowerCase())) return;
    const path = product ? `${product[1]}/products/${handle}` : `${collection![1]}/collections/${handle}`;
    found.push({rank, kind: product ? 'product' : 'collection', url: `${u.origin}${path}`});
  };
  for (const match of html.matchAll(HREF)) add(match[1] ?? match[2] ?? '', match.index >= main ? 0 : 1);
  for (const href of mentionedHrefs(html)) add(href, 2);
  // A stable sort: same rank, same order as in the page.
  const ordered = [...found].sort((a, b) => a.rank - b.rank);
  const unique = (kind: 'collection' | 'product') => [...new Set(ordered.filter(x => x.kind === kind).map(x => x.url))];
  const products = unique('product');
  return {collections: unique('collection'), products: [...products.filter(p => !isGiftCard(p)), ...products.filter(isGiftCard)]};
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

/** Options that decide what a run measures. */
export interface MeasureOptions {
  pages?: boolean;
  themeStore?: boolean;
  /** `--app`: the Built for Shopify check needs the home page, a product and a collection too. */
  app?: boolean;
  mobile?: boolean;
  desktop?: boolean;
}

/**
 * What a run measures: whether it finds pages on the store, the pages, and the devices. `--pages`,
 * and `--theme-store` or `--app` with one address, find a collection and a product. One page is measured on
 * mobile and desktop unless one is asked for; several pages take long, so mobile only unless
 * desktop is asked for too, or the Theme Store check needs both.
 */
export function measurePlan(urls: string[], o: MeasureOptions): {discover: boolean; plan: PlannedPage[]; formFactors: FormFactor[]} {
  const discover = Boolean(o.pages || ((o.themeStore || o.app) && urls.length === 1));
  const plan = planPages(urls, discover);
  const formFactors: FormFactor[] =
    Boolean(o.mobile) === Boolean(o.desktop) ? (plan.length > 1 && !o.mobile && !o.themeStore ? ['mobile'] : ['mobile', 'desktop']) : o.mobile ? ['mobile'] : ['desktop'];
  return {discover, plan, formFactors};
}

/**
 * Query parameters of an address that the pages found from it keep: `preview_theme_id`, to measure
 * a theme that is not published, and `pb`, Shopify's switch for the preview bar.
 */
const KEPT_PARAMS = ['preview_theme_id', 'pb'];

/** The parameters of `url` that pages found from it keep, in the order written. */
export function keptParams(url: string): [string, string][] {
  try {
    return [...new URL(url).searchParams].filter(([name]) => KEPT_PARAMS.includes(name));
  } catch {
    return [];
  }
}

/** `url` with the parameters given added, unless it already has them. */
export function withParams(url: string, params: [string, string][]): string {
  if (!params.length) return url;
  try {
    const u = new URL(url);
    for (const [name, value] of params) if (!u.searchParams.has(name)) u.searchParams.append(name, value);
    return u.href;
  } catch {
    return url;
  }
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
  /** False when the page is not a Shopify store: it has no `/collections/all` to fall back on. */
  shopify?: boolean;
}

/**
 * A page of `kind` linked from the pages measured so far, latest first (a product from the
 * collection before one from the home page), and a gift card only when there is nothing else.
 * Without any collection link, `/collections/all`, which every Shopify store has unless it was
 * removed.
 */
export function findPage(kind: PageKind, measured: MeasuredPage[], taken: Set<string>): string | undefined {
  const found: string[] = [];
  for (const page of [...measured].reverse()) {
    const links = findPageLinks(page.html, page.finalUrl);
    found.push(...(kind === 'collection' ? links.collections : kind === 'product' ? links.products : []));
  }
  const free = found.filter(u => !taken.has(u));
  const url = free.find(u => !isGiftCard(u)) ?? free[0];
  if (url) return url;
  if (kind === 'collection' && measured[0] && measured[0].shopify !== false) {
    const all = new URL('/collections/all', measured[0].finalUrl).href;
    if (!taken.has(all)) return all;
  }
  return undefined;
}
