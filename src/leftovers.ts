/**
 * Possible leftovers: code that may stay behind after an app is gone or replaced.
 * Gambit never states these as facts; the report always calls them "possible leftovers".
 */
import type {Leftover, NetRecord, Piece} from './types.js';
import {normalizeUrl} from './attribute/classify.js';

interface Library {
  name: string;
  /** Tested against the lower-case file name. */
  file: RegExp;
  /** Optional extra test on the whole lower-case URL. */
  url?: RegExp;
}

const HASH = '(?:[.-][0-9a-f]{6,})?';
export const LIBRARIES: Library[] = [
  {name: 'jQuery', file: new RegExp(`^(?:vendor[-.])?jquery(?:[-.]?v?\\d+(?:\\.\\d+)*)?(?:\\.slim)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'jQuery UI', file: new RegExp(`^jquery[-.]ui(?:[-.]\\d+(?:\\.\\d+)*)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Swiper', file: new RegExp(`^swiper(?:-bundle|-element-bundle)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Slick', file: new RegExp(`^slick(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Flickity', file: new RegExp(`^flickity(?:\\.pkgd)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Owl Carousel', file: new RegExp(`^owl\\.carousel(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Splide', file: new RegExp(`^splide(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Lodash', file: new RegExp(`^lodash(?:\\.core)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Underscore', file: new RegExp(`^underscore(?:-min|\\.min)?${HASH}\\.js$`)},
  {name: 'Moment.js', file: new RegExp(`^moment(?:-with-locales)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Vue', file: new RegExp(`^vue(?:\\.global|\\.runtime(?:\\.global)?)?(?:\\.prod|\\.min)?${HASH}\\.js$`)},
  {name: 'React', file: new RegExp(`^react(?:\\.production)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'ReactDOM', file: new RegExp(`^react-dom(?:\\.production)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'GSAP', file: new RegExp(`^gsap(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Lottie', file: new RegExp(`^lottie(?:-web|_light|\\.light)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Axios', file: new RegExp(`^axios(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Fancybox', file: new RegExp(`^(?:jquery\\.)?fancybox(?:\\.umd)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'lazysizes', file: new RegExp(`^lazysizes(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Bootstrap', file: new RegExp(`^bootstrap(?:\\.bundle)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Glide', file: new RegExp(`^glide(?:\\.modular\\.esm|\\.esm)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Tippy', file: new RegExp(`^tippy(?:-bundle)?(?:\\.umd|\\.iife)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Popper', file: new RegExp(`^popper(?:-lite|-base)?(?:\\.umd)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Day.js', file: new RegExp(`^dayjs(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Luxon', file: new RegExp(`^luxon(?:\\.min)?${HASH}\\.js$`)},
  {name: 'PhotoSwipe', file: new RegExp(`^photoswipe(?:\\.umd|\\.esm)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Masonry', file: new RegExp(`^masonry(?:\\.pkgd)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'imagesLoaded', file: new RegExp(`^imagesloaded(?:\\.pkgd)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Isotope', file: new RegExp(`^isotope(?:\\.pkgd)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Handlebars', file: new RegExp(`^handlebars(?:\\.runtime)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'AOS', file: new RegExp(`^aos(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Micromodal', file: new RegExp(`^micromodal(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Select2', file: new RegExp(`^select2(?:\\.full)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'SweetAlert2', file: new RegExp(`^sweetalert2(?:\\.all)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Choices', file: new RegExp(`^choices(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Hammer.js', file: new RegExp(`^hammer(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Preact', file: new RegExp(`^preact(?:\\.umd|\\.module)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'intl-tel-input', file: new RegExp(`^intltelinput(?:-jquery)?(?:\\.min)?${HASH}\\.js$`)},
  {name: 'Alpine.js', file: /^(?:alpine|cdn)(?:\.min)?\.js$/, url: /alpinejs/},
  {name: 'Font Awesome', file: /^(?:all|fontawesome|font-awesome)(?:\.min)?\.(?:css|js)$/, url: /font-?awesome/},
];

export function detectLibrary(url: string): string | undefined {
  let path: string;
  try {
    path = new URL(url).pathname.toLowerCase();
  } catch {
    return undefined;
  }
  const file = path.split('/').pop() ?? '';
  const lowerUrl = url.toLowerCase();
  return LIBRARIES.find(l => l.file.test(file) && (!l.url || l.url.test(lowerUrl)))?.name;
}

const FAILING_TYPES = new Set(['Script', 'Stylesheet', 'Document']);

export function findLeftovers(records: NetRecord[], pieceOf: (url: string) => Piece | undefined): Leftover[] {
  const leftovers: Leftover[] = [];

  // 1. Requests from apps or tags that fail.
  const failing = new Map<string, Leftover>();
  for (const r of records) {
    if (r.statusCode < 400) continue;
    const piece = pieceOf(r.url);
    if (!piece || (piece.kind !== 'app' && piece.kind !== 'tag')) continue;
    // For apps, a missing resource of any type is telling; for tags, only code and styles.
    const telling = FAILING_TYPES.has(r.resourceType) || (piece.kind === 'app' && (r.statusCode === 404 || r.statusCode === 410));
    if (!telling) continue;
    const entry = failing.get(piece.id) ?? {type: 'failing-requests' as const, pieceIds: [piece.id], urls: []};
    if (!entry.urls.some(u => u.url === r.url)) entry.urls.push({url: r.url, statusCode: r.statusCode, pieceId: piece.id});
    failing.set(piece.id, entry);
  }
  leftovers.push(...failing.values());

  // 2. The same library loaded more than once.
  const libs = new Map<string, Map<string, {url: string; pieceId?: string}>>();
  for (const r of records) {
    if (r.resourceType !== 'Script' && r.resourceType !== 'Stylesheet') continue;
    if (r.statusCode >= 400) continue;
    const lib = detectLibrary(r.url);
    if (!lib) continue;
    const seen = libs.get(lib) ?? new Map();
    const key = normalizeUrl(r.url);
    if (!seen.has(key)) seen.set(key, {url: r.url, pieceId: pieceOf(r.url)?.id});
    libs.set(lib, seen);
  }
  for (const [library, copies] of libs) {
    if (copies.size < 2) continue;
    const urls = [...copies.values()];
    leftovers.push({
      type: 'duplicate-library',
      library,
      pieceIds: [...new Set(urls.map(u => u.pieceId).filter((id): id is string => Boolean(id)))],
      urls,
    });
  }

  // 3. Scripts still loaded through the legacy ScriptTag API (one entry for all of them).
  const scriptTag: Leftover = {type: 'scripttag', pieceIds: [], urls: []};
  for (const r of records) {
    const piece = pieceOf(r.url);
    if (!piece || !piece.urls.some(u => u.url === r.url && u.evidence === 'scripttag')) continue;
    if (scriptTag.urls.some(u => u.url === r.url)) continue;
    scriptTag.urls.push({url: r.url, statusCode: r.statusCode, pieceId: piece.id});
    if (!scriptTag.pieceIds.includes(piece.id)) scriptTag.pieceIds.push(piece.id);
  }
  if (scriptTag.urls.length) leftovers.push(scriptTag);

  return leftovers;
}
