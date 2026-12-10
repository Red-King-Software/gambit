/**
 * Decides who owns each URL: an app, a third-party tag, the theme, Shopify...
 *
 * Rules, in order (docs/attribution.md explains the evidence behind each one):
 *  1. Lighthouse's own code and browser extensions are ignored.
 *  2. `cdn.shopify.com/proxy/<hash>/<host>/<path>` is unwrapped to `https://<host>/<path>`.
 *  3. Exact URLs found inside an app block, or in the ScriptTag loader, belong to that app.
 *  4. `cdn.shopify.com/extensions/<id>/` belongs to the app whose block mentions that id. App embed
 *     scripts are injected after the blocks, so when the id is not inside any block Gambit looks at
 *     what the extension loads, then at names (extension folder, file name).
 *  5. `/web-pixels@.../web-pixel-<id>@` is a web pixel (Shopify's own pixels go to Shopify);
 *     requests made inside a pixel's sandbox iframe belong to that pixel.
 *  6. Store and Shopify CDN paths: theme (`/cdn/shop/t/<n>/`), store content, platform code.
 *  7. Public CDNs for libraries and fonts (jsDelivr, cdnjs, Google Fonts...): the file belongs to
 *     whoever loaded it, and to the theme when the page's own HTML did. Otherwise, the CDN's name.
 *  8. Vendors (third-party-web entity, root domain or host) claimed by an app's block or ScriptTag.
 *  9. A vendor whose name matches exactly one installed app (`rebuyengine.com` and `rebuy-...`).
 * 10. Video players (YouTube, Vimeo, Wistia...) go with whoever loaded them: the app, or the theme
 *     when the page's HTML or the theme's code placed the player. A player in an app block claims
 *     that file only. Loaded by a tag manager or by nothing known, a player is a tag with its name.
 * 11. Known third parties (third-party-web) become tags; anything else belongs to the app that
 *     loaded it (initiator chain), and otherwise becomes a tag named after its domain.
 */
import thirdPartyWeb from 'third-party-web';
import type {Attribution, Evidence, NetRecord, PageFacts} from '../types.js';

const SHOPIFY_HOSTS = /(^|\.)(shopify\.com|shopifysvc\.com|shopifycloud\.com|shopifycdn\.net|shopifycdn\.com|myshopify\.com|shop\.app|shopifyapps\.com)$/i;
/** Hosting and CDN domains shared by many vendors: claim the full hostname, never the root domain. */
const SHARED_ROOTS = new Set([
  'cloudfront.net', 'amazonaws.com', 'googleapis.com', 'gstatic.com', 'jsdelivr.net', 'unpkg.com',
  'cloudflare.com', 'azureedge.net', 'akamaihd.net', 'akamaized.net', 'fastly.net', 'herokuapp.com',
  'firebaseapp.com', 'web.app', 'vercel.app', 'netlify.app', 'b-cdn.net', 'github.io', 'windows.net',
  'googleusercontent.com', 'appspot.com', 'digitaloceanspaces.com', 'cdninstagram.com', 'jquery.com', 'kxcdn.com',
]);
const SHARED_ENTITY_CATEGORIES = new Set(['cdn', 'hosting']);
/**
 * Public CDNs for libraries and fonts. Anyone can load a file from them, so the CDN says nothing
 * about who chose it: a carousel of the theme, the code of an app, a font of a chat widget.
 */
const LIBRARY_CDN =
  /(?:^|\.)(?:jsdelivr\.net|unpkg\.com|npmcdn\.com|jquery\.com|bootstrapcdn\.com|aspnetcdn\.com|jspm\.io|typekit\.net|fontawesome\.com)$|^(?:cdnjs\.cloudflare\.com|ajax\.googleapis\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|esm\.sh)$/i;
/**
 * Video players (third-party-web entities). A theme section with a video uses them as often as an
 * app does, so the vendor alone does not make a player a tag. JW Player is left out: third-party-web
 * files it under advertising.
 */
const VIDEO_PLAYERS = new Set(['YouTube', 'Google Video', 'Vimeo', 'Wistia', 'Brightcove', 'Vidyard']);
const isVideoPlayer = (url: string): boolean => VIDEO_PLAYERS.has(getEntity(url)?.name ?? '');
/** Whether a URL is on a public CDN for libraries and fonts, which says nothing about who chose the file. */
export function isLibraryCdn(url: string): boolean {
  return LIBRARY_CDN.test(hostOf(url));
}

/** Whether a URL is on hosting that many vendors and stores share (S3, CloudFront, Heroku...). */
export function isSharedHost(url: string): boolean {
  if (SHARED_ROOTS.has(rootDomain(url))) return true;
  return getEntity(url)?.categories.some(c => SHARED_ENTITY_CATEGORIES.has(c)) ?? false;
}
const IGNORED = /^(_lighthouse-eval\.js|chrome-extension:|data:|blob:|about:)/;
const BROWSER_KEYS = new Set(['Unattributable', 'Browser', 'Browser GC']);

const EXTENSION_PATH = /\/extensions\/([0-9a-f]{8}-[0-9a-f-]{20,})\/([^/?#]+)\/(?:assets\/)?([^/?#]*)/i;
const PIXEL_PATH = /\/web-pixels@[^/]+\/(?:(app|custom)\/)?web-pixel-([^@/]+)@/i;
const THEME_PATH = /^\/cdn\/shop\/t\/\d+\/|^\/s\/files\/.+\/t\/\d+\/(assets|compiled_assets)\//i;
/** Hydrogen storefronts deployed on Oxygen serve their own code from here. */
export const OXYGEN_PATH = /^\/oxygen(?:-v\d+)?\//i;
const CONTENT_PATH = /^\/cdn\/shop\/(files|products|collections|articles|blogs|pages|images|videos)\/|^\/s\/files\/|^\/videos\/c\//i;
const PLATFORM_PATH = /^\/cdn\/(shopifycloud|wpm)\/|^\/shopifycloud\/|^\/(checkouts|cart|account|services|wpm|\.well-known|api|search|recommendations|sf_private_access_tokens)\b/i;
const PROXY = /^https?:\/\/cdn\.shopify\.com\/proxy\/[0-9a-f]{16,}\/(.+)$/i;
const APP_PROXY_PATH = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?apps\/([^/?#]+)/i;

/**
 * Words too common in app names to link anything by themselves, plus the big ad platforms,
 * whose tags are usually added by tag managers and pixels rather than by a same-named app.
 */
const STOP_WORDS = new Set([
  'app', 'apps', 'shopify', 'shop', 'store', 'theme', 'block', 'blocks', 'embed', 'extension', 'test',
  'pixel', 'pixels', 'tracking', 'tracker', 'marketing', 'email', 'reviews', 'review', 'product',
  'products', 'cart', 'chat', 'live', 'consent', 'cookie', 'cookies', 'gdpr', 'popup', 'popups', 'upsell',
  'sales', 'sale', 'loyalty', 'rewards', 'referrals', 'search', 'filter', 'filters', 'analytics',
  'conversion', 'smart', 'engine', 'personalization', 'plus', 'free', 'easy', 'order', 'orders', 'limits',
  'button', 'buttons', 'page', 'pages', 'form', 'forms', 'video', 'videos', 'youtube', 'vimeo', 'social', 'google', 'facebook',
  'meta', 'instagram', 'tiktok', 'pinterest', 'snapchat', 'amazon', 'microsoft', 'bing', 'twitter',
  'reddit', 'wishlist', 'bundle', 'bundles', 'subscription', 'subscriptions', 'testing', 'helpdesk',
  'recommendations', 'assistant', 'widget', 'widgets', 'core', 'global', 'main', 'script', 'scripts',
  'loader', 'static', 'assets', 'onsite', 'feed', 'feeds', 'ads', 'channel', 'sync', 'manager', 'tags',
  'shipping', 'delivery', 'returns', 'payments', 'checkout', 'translate', 'translation', 'currency',
  'converter', 'media', 'content', 'images', 'image', 'sms', 'push', 'notifications', 'messenger',
  'support', 'customer', 'customers', 'trust', 'badges', 'badge', 'size', 'chart', 'stock', 'inventory',
  'sticky', 'quick', 'view', 'mobile', 'web', 'online', 'commerce', 'ecommerce', 'tools', 'tool', 'suite',
  'pro', 'ultimate', 'advanced', 'simple', 'better', 'best', 'super', 'magic', 'with', 'and', 'for', 'the',
  'from', 'your', 'data', 'events', 'event', 'tag', 'cdn', 'sdk', 'api', 'www', 'bundle', 'module', 'modules',
]);

export interface Entity {
  name: string;
  categories: string[];
}

export function getEntity(url: string): Entity | undefined {
  try {
    const e = thirdPartyWeb.getEntity(url) as Entity | undefined;
    return e ? {name: e.name, categories: e.categories} : undefined;
  } catch {
    return undefined;
  }
}

export function rootDomain(url: string): string {
  try {
    return thirdPartyWeb.getRootDomain(url) || new URL(url).hostname;
  } catch {
    return url;
  }
}

/** `cdn.shopify.com/proxy/<hash>/apps.example.com/x.js` → `https://apps.example.com/x.js` */
export function unwrapProxy(url: string): string {
  const m = PROXY.exec(url);
  return m ? `https://${m[1]}` : url;
}

/** URL without hash, query or protocol, for matching. */
export function normalizeUrl(url: string): string {
  try {
    const u = new URL(url.startsWith('//') ? `https:${url}` : url);
    return `${u.hostname}${u.pathname}`.toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

/** Words that read better in capitals in an app name (`consentmo-gdpr` → `Consentmo GDPR`). */
const ACRONYMS = new Set([
  'ai', 'api', 'ar', 'b2b', 'ccpa', 'cod', 'crm', 'cro', 'd2c', 'dtc', 'faq', 'ga4', 'gdpr', 'gtm',
  'pdf', 'pos', 'qr', 'seo', 'sku', 'sms', 'ugc', 'upc', 'url', 'utm', 'vip',
]);

/** "judge-me-reviews" → "Judge Me Reviews" */
export function prettifyHandle(handle: string): string {
  return handle
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map(w => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.replace(/^\w/, c => c.toUpperCase())))
    .join(' ');
}

/** Extension folder `restockrocket-656` → `restockrocket`; versions and dates give nothing. */
export function extensionFolderName(folder: string): string | undefined {
  const base = folder.replace(/-\d+$/, '');
  if (!/[a-z]{3,}/i.test(base) || /^\d{4}-\d{2}-\d{2}/.test(base) || /^v?\d+(\.\d+)+$/.test(base)) return undefined;
  return base;
}

/** Distinctive words of a name, for name matching. */
export function nameTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(w => w.length >= 4 && !STOP_WORDS.has(w) && !/^\d+$/.test(w) && !/^[0-9a-f]{8,}$/.test(w));
}

/** `sdk.postscript.io` → `postscript` */
export function domainLabel(url: string): string {
  return rootDomain(url).split('.')[0] ?? '';
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/** The keys an app uses to claim a vendor's requests: entity name, root domain, host. */
export function claimKeys(url: string): string[] {
  const host = hostOf(url);
  if (!host) return [];
  const keys: string[] = [`host:${host}`];
  const root = rootDomain(url);
  if (root && !SHARED_ROOTS.has(root) && root !== host) keys.push(`root:${root}`);
  const entity = getEntity(url);
  if (entity && entity.name !== 'Shopify' && !entity.categories.some(c => SHARED_ENTITY_CATEGORIES.has(c))) {
    keys.push(`entity:${entity.name}`);
  }
  return keys;
}

interface Claim {
  id: string;
  name: string;
  evidence: Evidence;
}

interface NameCandidate {
  claim: Claim;
  tokens: string[];
  compact: string;
}

export interface Classifier {
  /** Who owns a URL. Pass the request when you have it: requests inside pixel iframes go to the pixel. */
  classify(url: string, record?: NetRecord): Attribution | null;
  facts: PageFacts;
}

export interface ClassifierInput {
  pageUrl: string;
  /** URL of the main HTML document (after redirects). */
  documentUrl: string;
  facts: PageFacts;
  records: NetRecord[];
}

export function appIdForHandle(handle: string): string {
  return `app:${handle.toLowerCase()}`;
}

export function createClassifier(input: ClassifierInput): Classifier {
  const {facts, records} = input;
  const storeHosts = new Set<string>([hostOf(input.pageUrl), hostOf(input.documentUrl)]);
  if (facts.shop) storeHosts.add(facts.shop.toLowerCase());
  for (const h of [...storeHosts]) {
    if (h.startsWith('www.')) storeHosts.add(h.slice(4));
    else if (h) storeHosts.add(`www.${h}`);
  }
  storeHosts.delete('');
  const documentKey = normalizeUrl(input.documentUrl);

  // --- Claims from the HTML -------------------------------------------------
  const extensionToApp = new Map<string, Claim>();
  const exact = new Map<string, Claim>();
  const keyClaims = new Map<string, Claim | null>(); // null = claimed by several apps
  const claimKey = (key: string, claim: Claim) => {
    const current = keyClaims.get(key);
    if (current === undefined) keyClaims.set(key, claim);
    else if (current && current.id !== claim.id) keyClaims.set(key, null);
  };
  const candidates: NameCandidate[] = [];

  const isStoreOrShopify = (host: string) => storeHosts.has(host) || SHOPIFY_HOSTS.test(host);

  for (const block of facts.appBlocks) {
    const claim: Claim = {id: appIdForHandle(block.handle), name: prettifyHandle(block.handle), evidence: 'app-block'};
    candidates.push({claim, tokens: nameTokens(block.handle), compact: block.handle.toLowerCase().replace(/[^a-z0-9]/g, '')});
    for (const id of block.extensionIds) extensionToApp.set(id, {...claim, evidence: 'extension'});
    for (const raw of block.urls) {
      const url = unwrapProxy(raw);
      const host = hostOf(url);
      if (!host || EXTENSION_PATH.test(url)) continue;
      let path = '';
      try {
        path = new URL(url).pathname;
      } catch {
        continue;
      }
      if (storeHosts.has(host)) {
        // Only app proxies on the store domain say something about the app.
        if (APP_PROXY_PATH.test(path)) exact.set(normalizeUrl(url), claim);
        continue;
      }
      if (SHOPIFY_HOSTS.test(host)) continue;
      exact.set(normalizeUrl(url), claim);
      // A file on a public library CDN, or a video player, claims that file, never the rest of the
      // CDN or of the video service, which the theme may use too.
      if (!LIBRARY_CDN.test(host) && !isVideoPlayer(url)) for (const key of claimKeys(url)) claimKey(key, claim);
    }
  }

  for (const raw of facts.scriptTags) {
    const url = unwrapProxy(raw);
    const host = hostOf(url);
    if (!host || isStoreOrShopify(host)) continue;
    // A ScriptTag may belong to an app that also has a block: then it is that app.
    const viaBlock = claimKeys(url).map(k => keyClaims.get(k)).find(Boolean) ?? matchCandidates(candidates, [domainLabel(url)]);
    const entity = getEntity(url);
    const vendor = entity && entity.name !== 'Shopify' ? entity.name : rootDomain(url);
    const claim: Claim = viaBlock
      ? {...viaBlock, evidence: 'scripttag'}
      : {id: `scripttag:${vendor.toLowerCase()}`, name: vendor, evidence: 'scripttag'};
    exact.set(normalizeUrl(url), claim);
    exact.set(normalizeUrl(raw), claim);
    if (!LIBRARY_CDN.test(host) && !isVideoPlayer(url)) for (const key of claimKeys(url)) claimKey(key, claim);
    if (!viaBlock) {
      candidates.push({claim, tokens: nameTokens(`${domainLabel(url)} ${vendor}`), compact: domainLabel(url)});
    }
  }

  const pixels = new Map(facts.pixels.map(p => [p.id, p]));

  // One record per URL, preferring the main frame (main-thread time only comes from there).
  const recordByUrl = new Map<string, NetRecord>();
  for (const r of records) {
    const current = recordByUrl.get(r.url);
    if (!current || (current.target && current.target !== 'page' && (!r.target || r.target === 'page'))) recordByUrl.set(r.url, r);
  }
  const childrenOf = new Map<string, NetRecord[]>();
  for (const r of records) {
    if (!r.initiatorUrl) continue;
    const list = childrenOf.get(r.initiatorUrl) ?? [];
    list.push(r);
    childrenOf.set(r.initiatorUrl, list);
  }

  // Requests made inside a pixel sandbox iframe share that iframe's frame id.
  const pixelFrames = new Map<string, string>();
  for (const r of records) {
    const m = PIXEL_PATH.exec(r.url);
    if (m && r.resourceType === 'Document' && r.frameId) pixelFrames.set(r.frameId, m[2]!);
  }

  const pixelAttribution = (id: string): Attribution => {
    if (id.startsWith('shopify-')) return {id: 'shopify', kind: 'shopify', name: 'Shopify', evidence: 'web-pixel'};
    const cfg = pixels.get(id);
    const custom = cfg ? cfg.type === 'CUSTOM' : /custom/i.test(id);
    return {
      id: `pixel:${id}`,
      kind: custom ? 'tag' : 'app',
      name: custom ? `Custom pixel ${id}` : `App pixel ${id}`,
      evidence: 'web-pixel',
      blockPattern: `*web-pixel-${id}@*`,
    };
  };

  const fromClaim = (c: Claim, evidence: Evidence = c.evidence): Attribution => ({id: c.id, kind: 'app', name: c.name, evidence});
  const shopify = (evidence: Evidence = 'shopify'): Attribution => ({id: 'shopify', kind: 'shopify', name: 'Shopify', evidence});

  const vendorClaim = (url: string): Attribution | undefined => {
    for (const k of claimKeys(url)) {
      const c = keyClaims.get(k);
      if (c) return fromClaim(c, k.startsWith('entity:') ? 'third-party-web' : 'host');
    }
    return undefined;
  };
  const vendorNameMatch = (url: string, entity?: Entity): Attribution | undefined => {
    const c = matchCandidates(candidates, [domainLabel(url), entity?.name ?? '']);
    return c ? fromClaim(c, 'name-match') : undefined;
  };

  /** An extension whose id is in no block: what it loads, then its names. */
  const extensionOwner = (url: string, folder: string, file: string): Attribution | undefined => {
    for (const child of childrenOf.get(url) ?? []) {
      const host = hostOf(child.url);
      if (!host || isStoreOrShopify(host) || LIBRARY_CDN.test(host)) continue;
      const viaChild = vendorClaim(child.url) ?? vendorNameMatch(child.url, getEntity(child.url));
      if (viaChild) return {...viaChild, evidence: viaChild.evidence === 'name-match' ? 'name-match' : 'extension'};
    }
    const c = matchCandidates(candidates, [folder.replace(/-\d+$/, ''), file.replace(/\.[a-z0-9]+$/i, '')]);
    return c ? fromClaim(c, 'name-match') : undefined;
  };

  // --- Direct rules (no initiator) -----------------------------------------
  const direct = (rawUrl: string): Attribution | 'pending' | null => {
    if (IGNORED.test(rawUrl)) return null;
    if (BROWSER_KEYS.has(rawUrl)) return {id: 'browser', kind: 'browser', name: 'Browser', evidence: 'document'};
    const url = unwrapProxy(rawUrl);
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return {id: 'browser', kind: 'browser', name: 'Browser', evidence: 'document'};
    }
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;
    const key = normalizeUrl(url);
    const rec = recordByUrl.get(rawUrl);

    const claimed = exact.get(key) ?? exact.get(normalizeUrl(rawUrl));
    if (claimed) return fromClaim(claimed);

    const ext = EXTENSION_PATH.exec(url);
    if (ext && (host === 'cdn.shopify.com' || storeHosts.has(host))) {
      const pattern = `*/extensions/${ext[1]}/*`;
      const owner = extensionToApp.get(ext[1]!.toLowerCase());
      if (owner) return {...fromClaim(owner, 'extension'), blockPattern: pattern};
      const inferred = extensionOwner(rawUrl, ext[2]!, ext[3] ?? '');
      if (inferred) return {...inferred, blockPattern: pattern};
      return 'pending';
    }

    const pixel = PIXEL_PATH.exec(url);
    if (pixel) return pixelAttribution(pixel[2]!);

    if (storeHosts.has(host) || host === 'cdn.shopify.com') {
      if (THEME_PATH.test(path)) return {id: 'theme', kind: 'theme', name: 'Theme', evidence: 'theme-path'};
      if (host === 'cdn.shopify.com' && OXYGEN_PATH.test(path)) {
        return {id: 'theme', kind: 'theme', name: 'Storefront code', evidence: 'theme-path'};
      }
      if (CONTENT_PATH.test(path)) return {id: 'content', kind: 'content', name: 'Store content', evidence: 'theme-path'};
      if (host === 'cdn.shopify.com' || PLATFORM_PATH.test(path)) return shopify();
      if (key === documentKey) return {id: 'page', kind: 'page', name: 'Page', evidence: 'document'};
      if (APP_PROXY_PATH.test(path)) return 'pending';
      if (rec?.resourceType === 'Document') return shopify();
      if (rec && ['Script', 'Stylesheet', 'Font'].includes(rec.resourceType)) {
        return {id: 'theme', kind: 'theme', name: 'Theme', evidence: 'theme-path'};
      }
      return 'pending';
    }

    if (SHOPIFY_HOSTS.test(host)) return shopify();
    if (LIBRARY_CDN.test(host)) return 'pending';
    const entity = getEntity(url);
    if (entity?.name === 'Shopify') return shopify();

    const claimedVendor = vendorClaim(url);
    if (claimedVendor) return claimedVendor;
    if (entity) {
      const named = vendorNameMatch(url, entity);
      if (named) return named;
      // A video player goes with whoever placed it, through the initiator chain.
      if (VIDEO_PLAYERS.has(entity.name)) return 'pending';
      return {id: `tag:${entity.name.toLowerCase()}`, kind: 'tag', name: entity.name, evidence: 'third-party-web'};
    }
    return 'pending';
  };

  // --- Fallbacks once direct rules and the initiator chain fail ------------
  const fallback = (rawUrl: string): Attribution => {
    const url = unwrapProxy(rawUrl);
    const ext = EXTENSION_PATH.exec(url);
    if (ext) {
      const name = extensionFolderName(ext[2]!);
      return {
        id: `extension:${name ?? ext[1]!.slice(0, 8)}`,
        kind: 'app',
        name: name ? prettifyHandle(name) : `App extension ${ext[1]!.slice(0, 8)}`,
        evidence: 'extension',
        blockPattern: `*/extensions/${ext[1]}/*`,
      };
    }
    let parsed: URL | undefined;
    try {
      parsed = new URL(url);
    } catch {
      /* handled below */
    }
    const host = parsed?.hostname.toLowerCase() ?? '';
    if (parsed && storeHosts.has(host)) {
      const proxy = APP_PROXY_PATH.exec(parsed.pathname);
      if (proxy) {
        return {
          id: `proxy:${proxy[1]!.toLowerCase()}`,
          kind: 'app',
          name: `App proxy /apps/${proxy[1]}`,
          evidence: 'app-proxy',
          blockPattern: `*${host}/apps/${proxy[1]}*`,
        };
      }
      return shopify();
    }
    const named = vendorNameMatch(url);
    if (named) return named;
    const root = rootDomain(url);
    const name = SHARED_ROOTS.has(root) ? host : root;
    return {id: `tag:${name.toLowerCase()}`, kind: 'tag', name, evidence: 'host'};
  };

  /**
   * A file on a public library CDN goes with whoever loaded it: an app, a tag or Shopify, or the
   * theme when the page's HTML or the theme's code did. Blocking it for --impact blocks that file
   * only, not the whole CDN, which the theme may use too.
   */
  const libraryOwner = (parent: Attribution, url: string): Attribution | null => {
    if (parent.kind === 'page' || parent.kind === 'theme') {
      return {id: 'theme', kind: 'theme', name: parent.kind === 'theme' ? parent.name : facts.headless ? 'Storefront code' : 'Theme', evidence: 'initiator'};
    }
    if (parent.kind === 'shopify') return shopify('initiator');
    if (parent.kind === 'app' || parent.kind === 'tag') {
      return {...parent, evidence: 'initiator', blockPattern: `*://${url.replace(/^https?:\/\//i, '')}`};
    }
    return null;
  };
  /**
   * A video player placed by the page's HTML or the theme belongs to the theme, marked as a video
   * player so the report can say why. One loaded by an app or by Shopify stays with it. One loaded by
   * a tag (a tag manager) keeps the player's name, as any vendor a tag manager loads.
   */
  const playerOwner = (parent: Attribution): Attribution | null => {
    if (parent.kind === 'page' || parent.kind === 'theme') {
      return {id: 'theme', kind: 'theme', name: parent.kind === 'theme' ? parent.name : facts.headless ? 'Storefront code' : 'Theme', evidence: 'video-player'};
    }
    if (parent.kind === 'shopify') return shopify('initiator');
    if (parent.kind === 'app') return {...parent, evidence: 'initiator', blockPattern: undefined};
    return null;
  };
  /** A library CDN file whose loader is unknown keeps the CDN's name ("JSDelivr CDN"). */
  const libraryCdn = (url: string): Attribution => {
    const entity = getEntity(url);
    const name = entity?.name ?? hostOf(url);
    return {id: `tag:${name.toLowerCase()}`, kind: 'tag', name, evidence: entity ? 'third-party-web' : 'host'};
  };

  const cache = new Map<string, Attribution | null>();
  const resolving = new Set<string>();

  const byUrl = (rawUrl: string): Attribution | null => {
    if (cache.has(rawUrl)) return cache.get(rawUrl)!;
    const d = direct(rawUrl);
    let result: Attribution | null;
    if (d !== 'pending') {
      result = d;
    } else {
      // An app owns what it loads. A tag manager or the theme loading an unknown vendor is
      // better shown as that vendor, so those fall through to the domain name. A file on a public
      // library CDN has no vendor of its own, so it goes with whoever loaded it.
      result = null;
      const url = unwrapProxy(rawUrl);
      const library = LIBRARY_CDN.test(hostOf(url));
      const player = isVideoPlayer(url);
      const rec = recordByUrl.get(rawUrl);
      // A library goes with its loader only when that is a real address, not `webpack://` from a
      // source map, which would become a tag named after a file.
      const initiator = rec?.initiatorUrl && (!library || /^https?:/i.test(rec.initiatorUrl)) ? rec.initiatorUrl : undefined;
      if (initiator && initiator !== rawUrl && !resolving.has(rawUrl)) {
        resolving.add(rawUrl);
        const parent = byUrl(initiator);
        resolving.delete(rawUrl);
        if (library) {
          result = parent && libraryOwner(parent, url);
        } else if (player) {
          result = parent && playerOwner(parent);
        } else if (parent?.kind === 'app') {
          result = {...parent, evidence: 'initiator', blockPattern: undefined};
          const ext = EXTENSION_PATH.exec(url);
          if (ext) result.blockPattern = `*/extensions/${ext[1]}/*`;
        } else if (parent?.evidence === 'video-player') {
          // Whatever a theme's video player loads is part of that video.
          result = parent;
        }
      }
      result ??= library || player ? libraryCdn(url) : fallback(rawUrl);
    }
    cache.set(rawUrl, result);
    return result;
  };

  const classify = (rawUrl: string, record?: NetRecord): Attribution | null => {
    // Pixel sandboxes run in their own iframe: whatever loads there belongs to the pixel.
    if (record?.frameId && pixelFrames.has(record.frameId) && !PIXEL_PATH.test(rawUrl) && !IGNORED.test(rawUrl)) {
      return {...pixelAttribution(pixelFrames.get(record.frameId)!), blockPattern: undefined};
    }
    return byUrl(rawUrl);
  };

  return {classify, facts};
}

/** The single app (or ScriptTag vendor) whose name matches these strings, if exactly one does. */
function matchCandidates(candidates: NameCandidate[], strings: string[]): Claim | undefined {
  const words = new Set<string>();
  for (const s of strings) {
    for (const t of nameTokens(s)) words.add(t);
    const compact = s.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (compact.length >= 6) words.add(compact);
  }
  if (!words.size) return undefined;
  const hits = new Map<string, Claim>();
  for (const c of candidates) {
    const match = [...words].some(
      w =>
        c.tokens.some(t => t === w || (t.length >= 5 && w.length >= 5 && (w.includes(t) || t.includes(w)))) ||
        (w.length >= 6 && c.compact.includes(w)),
    );
    if (match) hits.set(c.claim.id, c.claim);
  }
  return hits.size === 1 ? [...hits.values()][0] : undefined;
}
