/**
 * Inline scripts outside app blocks: the ones Shopify prints, and code that an app or a tag pasted
 * into the theme (`theme.liquid`, snippets). docs/attribution.md explains the rules.
 *
 * Pasted code goes to an app or a tag only when its marks name exactly one app or tag that Gambit
 * already found on the same page:
 *  - the script's `id` (`consentmo-...`, or the `oke-` prefix that Okendo's own block uses);
 *  - a global the script defines (`var Tagalys`, `window.KiwiSizing = ...`);
 *  - the URLs in its code (an install snippet that loads the vendor's file), except the store's own
 *    domains, public library CDNs and shared hosting (S3, CloudFront...), which say nothing about
 *    who wrote the code.
 * If the marks name two different apps or tags, or none, the script stays with the page.
 */
import type {AppBlock, Attribution} from '../types.js';
import {isLibraryCdn, isSharedHost, nameTokens, rootDomain} from './classify.js';
import {extractUrls} from './html.js';

/** One `<script>` element: where its tag starts, and its code as [start, end) offsets. */
export interface InlineScript {
  open: number;
  start: number;
  end: number;
  /** The opening tag, `<script id="..." type="...">`. */
  tag: string;
}

/**
 * Every `<script>` element of the page, in order. One pass from each `<script` to its `</script`,
 * so a `<script` written inside code does not count.
 */
export function inlineScripts(html: string): InlineScript[] {
  const lower = html.toLowerCase();
  const found: InlineScript[] = [];
  let at = 0;
  for (;;) {
    const open = lower.indexOf('<script', at);
    if (open < 0) break;
    const tagEnd = lower.indexOf('>', open);
    if (tagEnd < 0) break;
    const close = lower.indexOf('</script', tagEnd);
    const end = close < 0 ? html.length : close;
    if (/[\s>/]/.test(lower.charAt(open + 7))) found.push({open, start: tagEnd + 1, end, tag: html.slice(open, tagEnd + 1)});
    if (close < 0) break;
    at = close + 8;
  }
  return found;
}

/** The script whose code holds this offset, by binary search on scripts in page order. */
export function scriptAt(scripts: InlineScript[], offset: number): InlineScript | undefined {
  let lo = 0;
  let hi = scripts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const s = scripts[mid]!;
    if (offset < s.start) hi = mid - 1;
    else if (offset >= s.end) lo = mid + 1;
    else return s;
  }
  return undefined;
}

/** Shopify marks the scripts it prints: `<script data-source-attribution="shopify.dynamic_checkout...">`. */
const SHOPIFY_SCRIPT = /\bdata-source-attribution\s*=\s*["']?shopify\./i;
/** Loaders Shopify prints without a mark: the web pixels manager and the legacy ScriptTags. */
const SHOPIFY_LOADER = /\bvar\s+wpmLoader\s*=|\bfunction\s+asyncLoad\s*\(\s*\)[\s\S]{0,200}?\bvar\s+urls\s*=/;

export function isShopifyScript(html: string, s: InlineScript): boolean {
  return SHOPIFY_SCRIPT.test(s.tag) || SHOPIFY_LOADER.test(html.slice(s.start, s.end));
}

/** An app or a tag found on the page, with the names its pasted code may carry. */
export interface PasteOwner {
  attribution: Attribution;
  /** Words of its name and handle (5 letters or more), and the name without separators. */
  words: Set<string>;
  compact: string;
  /** First part of the ids and `data-` attributes inside its own app blocks (`oke` for `oke-reviews-settings`). */
  prefixes: Set<string>;
}

/** Prefixes that many apps and themes use, so they say nothing about who wrote the code. */
const GENERIC_PREFIXES = new Set([
  'app', 'apps', 'block', 'blocks', 'cart', 'data', 'footer', 'header', 'icon', 'json', 'main', 'page', 'product',
  'script', 'section', 'sections', 'shopify', 'slick', 'style', 'svg', 'swiper', 'template', 'theme', 'widget',
]);

/** `oke-widget-resize` → `oke`, `vwoCode` → `vwo`. */
export function firstPart(name: string): string {
  return (
    name
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .find(Boolean) ?? ''
  );
}

const compactOf = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * The apps and tags whose code may be pasted in the page: those found so far (not web pixels), and
 * every app with a block. `storeName` holds words of the store's own name (domain, shop handle):
 * an app named after the store says nothing about the store's own code.
 */
export function pasteOwners(
  found: Attribution[],
  blocks: AppBlock[],
  html: string,
  storeName: Set<string>,
  blockOwner: (block: AppBlock) => Attribution,
): PasteOwner[] {
  const owners = new Map<string, PasteOwner>();
  const add = (a: Attribution, ...names: string[]): PasteOwner => {
    let o = owners.get(a.id);
    if (!o) {
      o = {attribution: {...a, evidence: 'pasted-code', blockPattern: undefined}, words: new Set(), compact: compactOf(a.name), prefixes: new Set()};
      owners.set(a.id, o);
    }
    for (const n of names) for (const w of nameTokens(n)) if (w.length >= 5 && !storeName.has(w)) o.words.add(w);
    if ([...storeName].some(w => w.length >= 5 && o.compact.includes(w))) o.compact = '';
    return o;
  };
  for (const a of found) {
    if ((a.kind !== 'app' && a.kind !== 'tag') || a.id.startsWith('pixel:')) continue;
    add(a, a.name, a.id.replace(/^[a-z]+:/, ''));
  }
  for (const b of blocks) {
    const o = add(blockOwner(b), b.handle);
    for (const m of html.slice(b.range[0], b.range[1]).matchAll(/\bid\s*=\s*["']?([A-Za-z][\w-]*)|\bdata-([a-z][a-z0-9]*)-/g)) {
      const prefix = m[1] ? firstPart(m[1]) : m[2]!;
      if (prefix.length >= 3 && !GENERIC_PREFIXES.has(prefix) && !storeName.has(prefix)) o.prefixes.add(prefix);
    }
  }
  return [...owners.values()];
}

/** Globals a script defines: `var Tagalys;`, `window.KiwiSizing = ...` (5 letters or more). */
function definedGlobals(code: string): Set<string> {
  const names = new Set<string>();
  for (const m of code.matchAll(/(?:^|[;\s{}(])(?:var|let|const)\s+([A-Za-z_$][\w$]{4,})\s*[;=,]|\bwindow\.([A-Za-z_$][\w$]{4,})\s*=(?!=)/g)) {
    names.add((m[1] ?? m[2]!).toLowerCase());
  }
  return names;
}

/**
 * Who pasted this script, if its marks name exactly one app or tag of `owners`. `ownerOf` gives the
 * id of the piece a URL belongs to.
 */
export function pastedBy(
  html: string,
  s: InlineScript,
  owners: PasteOwner[],
  base: string,
  ownerOf: (url: string) => string | undefined,
): Attribution | undefined {
  if (!owners.length) return undefined;
  const code = html.slice(s.start, s.end);
  const named = new Set<PasteOwner>();
  const id = /\bid\s*=\s*["']?([^"'\s>]+)/i.exec(s.tag)?.[1];
  if (id) {
    const part = firstPart(id);
    const compact = compactOf(id);
    for (const o of owners) {
      if ((part.length >= 5 && o.words.has(part)) || (part.length >= 3 && o.prefixes.has(part)) || (o.compact.length >= 6 && compact.startsWith(o.compact))) named.add(o);
    }
  }
  const globals = definedGlobals(code);
  for (const o of owners) if ([...globals].some(g => o.words.has(g) || (g.length >= 6 && g === o.compact))) named.add(o);
  const byId = new Map(owners.map(o => [o.attribution.id, o]));
  const store = rootDomain(base);
  for (const url of extractUrls(code, base)) {
    if (!/^https?:/i.test(url) || isLibraryCdn(url) || isSharedHost(url) || rootDomain(url) === store) continue;
    const o = byId.get(ownerOf(url) ?? '');
    if (o) named.add(o);
  }
  return named.size === 1 ? [...named][0]!.attribution : undefined;
}
