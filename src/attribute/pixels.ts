/**
 * Names app web pixels after the app or tag they work for. docs/attribution.md explains the rule.
 *
 * The page lists every pixel with its settings (`configuration`), and those usually hold an account
 * or pixel ID: a Klaviyo company ID, a Meta pixel ID, a Clarity project ID. When one of those IDs
 * appears in the URL of a request that belongs to exactly one app or tag of the page, the pixel
 * takes its name. Pixels run in sandboxes and make almost no requests while the page loads, so
 * their own requests rarely say who they are.
 */
import type {Attribution, NetRecord} from '../types.js';
import {isLibraryCdn, isSharedHost, rootDomain} from './classify.js';
import {jsonAfter} from './html.js';

/**
 * Whether a setting looks like an account ID: 6 characters or more, letters, digits, `-` and `_`,
 * with a digit or with upper and lower case letters (`AbCdEf`, `n1czuictlc`), or 8 digits or more.
 * Words such as `default` or `custom`, and short numbers, would match unrelated requests.
 */
export function isAccountId(value: string): boolean {
  if (!/^[A-Za-z0-9_-]{6,}$/.test(value)) return false;
  if (/^\d+$/.test(value)) return value.length >= 8;
  return /\d/.test(value) || (/[a-z]/.test(value) && /[A-Z]/.test(value));
}

/** The account IDs in the settings of each app pixel, by pixel id. */
export function pixelAccountIds(html: string): Map<string, string[]> {
  const result = new Map<string, string[]>();
  const list = jsonAfter(html, /webPixelsConfigList["']?\s*:\s*/);
  if (!Array.isArray(list)) return result;
  for (const p of list) {
    if (!p || typeof p !== 'object') continue;
    const {id, type, configuration} = p as Record<string, unknown>;
    if (type !== 'APP' || id === undefined || typeof configuration !== 'string') continue;
    let settings: unknown;
    try {
      settings = JSON.parse(configuration);
    } catch {
      continue;
    }
    const ids = new Set<string>();
    const walk = (v: unknown): void => {
      if (v && typeof v === 'object') Object.values(v).forEach(walk);
      else if ((typeof v === 'string' || typeof v === 'number') && isAccountId(String(v))) ids.add(String(v));
    };
    walk(settings);
    if (ids.size) result.set(String(id), [...ids]);
  }
  return result;
}

const PIXEL_REQUEST = /\/web-pixels@|\/wpm@/i;

const isWordChar = (ch: string | undefined): boolean => ch !== undefined && /[A-Za-z0-9]/.test(ch);

/** Whether `id` appears in `text` as a whole word: no letter or digit right before or after it. */
export function hasWord(text: string, id: string): boolean {
  for (let at = text.indexOf(id); at >= 0; at = text.indexOf(id, at + 1)) {
    if (!isWordChar(text[at - 1]) && !isWordChar(text[at + id.length])) return true;
  }
  return false;
}

/** Whether `id` appears in the URL as a whole word, as it is or decoded. */
function inUrl(url: string, id: string): boolean {
  if (hasWord(url, id)) return true;
  try {
    return hasWord(decodeURIComponent(url), id);
  } catch {
    return false;
  }
}

/**
 * The app or tag whose requests carry one of these IDs, if exactly one does. Requests to the store's
 * own domain, public library CDNs and shared hosting do not count. `ownerOf` gives who a request
 * belongs to.
 */
export function pixelOwner(
  ids: string[],
  records: NetRecord[],
  storeUrl: string,
  ownerOf: (record: NetRecord) => Attribution | null,
): Attribution | undefined {
  const store = rootDomain(storeUrl);
  const owners = new Map<string, Attribution>();
  for (const r of records) {
    if (!/^https?:/i.test(r.url) || PIXEL_REQUEST.test(r.url) || isLibraryCdn(r.url) || isSharedHost(r.url) || rootDomain(r.url) === store) continue;
    if (!ids.some(id => inUrl(r.url, id))) continue;
    const a = ownerOf(r);
    if (a && (a.kind === 'app' || a.kind === 'tag') && !a.id.startsWith('pixel:')) owners.set(a.id, a);
  }
  return owners.size === 1 ? [...owners.values()][0] : undefined;
}
