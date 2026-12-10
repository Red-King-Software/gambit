/**
 * Reads what the store HTML says about its theme and apps.
 *
 * Patterns checked against real Online Store 2.0 storefronts (December 2026):
 * - App blocks and app embeds are wrapped in
 *   `<!-- BEGIN app block: shopify://apps/<handle>/blocks/<block>/<uuid> -->` ... `<!-- END app block -->`.
 *   The uuid in that comment is NOT the one in the CDN path, so the link between an app and its
 *   `cdn.shopify.com/extensions/<id>/...` files comes from the tags inside the block.
 * - Legacy ScriptTag scripts are listed in the `asyncLoad` loader: `var urls = [...]`.
 * - Web pixels are listed in `webPixelsConfigList: [...]`.
 * - `Shopify.theme = {...}` and `Shopify.shop = "..."` describe the theme and the shop.
 */
import type {AppBlock, PageFacts, PixelConfig} from '../types.js';

// A marker runs to the first `>` and its tail is checked in code. The page is untrusted, so the
// tail is a single `[^>]` run (a lazy tail followed by `\s*-->` took quadratic time on a marker
// padded with spaces) with a cap (without one, many markers with no `>` after them each scan to
// the end of the page). Real markers are under 150 characters.
const BLOCK_MARKER = /<!--\s*(BEGIN|END) app block([^>]{0,500})>/g;
const BLOCK_DETAILS = /^:\s*shopify:\/\/apps\/([^/\s]+)\/blocks\/([^/\s]+)/;
const JSON_ESCAPE = /\\\/|\\[uU]0026|&amp;/g;
const EXTENSION_ID = /cdn\.shopify\.com\/extensions\/([0-9a-f-]{20,})\//gi;
const URL_IN_TEXT = /(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}(?![a-z0-9(_-])(?::\d+)?(?:\/[^\s"'<>\\`)]*)?/gi;
const RELATIVE_ATTR = /\b(?:src|href)\s*=\s*["'](\/[^/"'][^"']*)["']/gi;

/**
 * Undo the escaping Liquid's `json` filter applies inside inline scripts, in one pass, so an
 * escaped ampersand followed by `amp;` stays `&amp;` instead of being unescaped twice.
 */
export function unescapeJsonText(text: string): string {
  return text.replace(JSON_ESCAPE, escape => (escape === '\\/' ? '/' : '&'));
}

/** Absolute URL, or undefined if it cannot be parsed. */
export function absolutize(raw: string, base: string): string | undefined {
  try {
    const withProtocol = raw.startsWith('//') ? `https:${raw}` : raw;
    return new URL(withProtocol, base).href;
  } catch {
    return undefined;
  }
}

/** URLs mentioned in a chunk of HTML (attributes, inline scripts, JSON). */
export function extractUrls(text: string, base: string): string[] {
  const clean = unescapeJsonText(text);
  const found = new Set<string>();
  for (const match of clean.matchAll(URL_IN_TEXT)) {
    const url = absolutize(match[0].replace(/[.,;]+$/, ''), base);
    if (url) found.add(url);
  }
  for (const match of clean.matchAll(RELATIVE_ATTR)) {
    const url = absolutize(match[1]!, base);
    if (url) found.add(url);
  }
  return [...found];
}

/** Find app blocks and app embeds, including nested ones. */
export function parseAppBlocks(html: string, base: string): AppBlock[] {
  const blocks: AppBlock[] = [];
  const stack: {handle: string; block: string; start: number}[] = [];
  for (const match of html.matchAll(BLOCK_MARKER)) {
    const [whole, edge, tail = ''] = match;
    // The tail ends the comment (`--`) and holds either the block details or only spaces.
    if (!tail.endsWith('--')) continue;
    const details = tail.slice(0, -2);
    const named = BLOCK_DETAILS.exec(details);
    if (!named && details.trim() !== '') continue;
    const handle = named?.[1];
    const block = named?.[2];
    const at = match.index ?? 0;
    if (edge === 'BEGIN' && handle) {
      stack.push({handle, block: block ?? '', start: at + whole.length});
    } else if (edge === 'END') {
      const open = stack.pop();
      if (!open) continue;
      blocks.push(makeBlock(open.handle, open.block, html, [open.start, at], base));
    }
  }
  // Unclosed blocks (truncated HTML): keep what we have up to the next marker.
  for (const open of stack) {
    blocks.push(makeBlock(open.handle, open.block, html, [open.start, Math.min(html.length, open.start + 20000)], base));
  }
  return blocks;
}

function makeBlock(handle: string, block: string, html: string, range: [number, number], base: string): AppBlock {
  const inner = html.slice(range[0], range[1]);
  const extensionIds = new Set<string>();
  for (const m of unescapeJsonText(inner).matchAll(EXTENSION_ID)) extensionIds.add(m[1]!.toLowerCase());
  return {handle, block, urls: extractUrls(inner, base), extensionIds: [...extensionIds], range};
}

/**
 * Returns the balanced JSON value (object or array) that starts at `from`,
 * skipping over strings so brackets inside them don't count.
 */
export function sliceBalanced(text: string, from: number): string | undefined {
  const open = text[from];
  if (open !== '[' && open !== '{') return undefined;
  let depth = 0;
  let inString: string | null = null;
  for (let i = from; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') i++;
      else if (ch === inString) inString = null;
      continue;
    }
    if (ch === '"' || ch === "'") inString = ch;
    else if (ch === '[' || ch === '{') depth++;
    else if (ch === ']' || ch === '}') {
      depth--;
      if (depth === 0) return text.slice(from, i + 1);
    }
  }
  return undefined;
}

export function jsonAfter(html: string, marker: RegExp): unknown {
  const m = marker.exec(html);
  if (!m) return undefined;
  const start = (m.index ?? 0) + m[0].length;
  const bracket = html.slice(start).search(/[[{]/);
  if (bracket < 0 || bracket > 5) return undefined;
  const raw = sliceBalanced(html, start + bracket);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export function parseScriptTags(html: string, base: string): string[] {
  const loader = html.indexOf('function asyncLoad');
  if (loader < 0) return [];
  const urls = jsonAfter(html.slice(loader, loader + 20000), /var\s+urls\s*=\s*/);
  if (!Array.isArray(urls)) return [];
  return urls
    .filter((u): u is string => typeof u === 'string')
    .map(u => absolutize(u, base))
    .filter((u): u is string => Boolean(u));
}

export function parsePixels(html: string): PixelConfig[] {
  const list = jsonAfter(html, /webPixelsConfigList["']?\s*:\s*/);
  if (!Array.isArray(list)) return [];
  return list
    .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === 'object')
    .map(p => ({
      id: String(p.id ?? ''),
      type: String(p.type ?? ''),
      apiClientId: typeof p.apiClientId === 'number' ? p.apiClientId : undefined,
      runtimeContext: typeof p.runtimeContext === 'string' ? p.runtimeContext : undefined,
    }))
    .filter(p => p.id);
}

export function parseTheme(html: string): PageFacts['theme'] {
  const theme = jsonAfter(html, /Shopify\.theme\s*=\s*/);
  if (!theme || typeof theme !== 'object') return undefined;
  const t = theme as Record<string, unknown>;
  return {
    name: typeof t.name === 'string' ? t.name : undefined,
    schemaName: typeof t.schema_name === 'string' ? t.schema_name : undefined,
    schemaVersion: typeof t.schema_version === 'string' ? t.schema_version : undefined,
    id: typeof t.id === 'number' || typeof t.id === 'string' ? t.id : undefined,
  };
}

export function parseShop(html: string): string | undefined {
  return /Shopify\.shop\s*=\s*["']([a-z0-9-]+\.myshopify\.com)["']/i.exec(html)?.[1];
}

export function parsePage(html: string, pageUrl: string): PageFacts {
  const theme = parseTheme(html);
  const shop = parseShop(html);
  const isShopify = Boolean(theme || shop) || /cdn\.shopify\.com|\/cdn\/shop\/|\/cdn\/shopifycloud\//.test(html);
  return {
    isShopify,
    headless: isShopify && !theme && (/cdn\.shopify\.com\/oxygen/.test(html) || !/Shopify\.(theme|shop)\b/.test(html)),
    theme,
    shop,
    appBlocks: parseAppBlocks(html, pageUrl),
    scriptTags: parseScriptTags(html, pageUrl),
    pixels: parsePixels(html),
  };
}
