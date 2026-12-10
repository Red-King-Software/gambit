/**
 * The theme and media section: the theme's own code and the images, videos and fonts that are not
 * part of an app or a tag. It reads the pieces analyze() built and does not change the verdict:
 * apps and tags keep their files in their own rows.
 */
import {THRESHOLDS, gradePiece, isPiece} from './grade.js';
import type {LcpElement, MediaFile, MediaGroup, MediaType, Piece, ThemeAndMedia} from './types.js';

/** What Lighthouse says about the Largest Contentful Paint, before Gambit finds the owner. */
export interface LcpInput {
  type: 'image' | 'text';
  url?: string;
  label?: string;
}

const IMAGE_EXT = /\.(avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i;
const VIDEO_EXT = /\.(m3u8|m4s|m4v|mov|mp4|mpd|ogv|webm)$/i;
const FONT_EXT = /\.(eot|otf|ttf|woff2?)$/i;
const CODE_EXT = /\.(css|js|mjs)$/i;
/** Videos uploaded to Shopify: `cdn.shopify.com/videos/c/...` or `<store>/cdn/shop/videos/...`. */
const VIDEO_PATH = /^\/(cdn\/shop\/)?videos\//i;

function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return '';
  }
}

/** Image, video or font, from the type Chrome gave the request or, failing that, the file name. */
export function mediaType(url: string, resourceType: string): MediaType | undefined {
  if (resourceType === 'Font') return 'font';
  if (resourceType === 'Media') return 'video';
  if (resourceType === 'Image') return 'image';
  const path = pathOf(url);
  if (VIDEO_PATH.test(path) || VIDEO_EXT.test(path)) return 'video';
  if (FONT_EXT.test(path)) return 'font';
  if (IMAGE_EXT.test(path)) return 'image';
  return undefined;
}

function isCode(url: string, resourceType: string): boolean {
  return resourceType === 'Script' || resourceType === 'Stylesheet' || CODE_EXT.test(pathOf(url));
}

/**
 * How far a file is past the "a bit heavy" limits, by time or by data, whichever is further.
 * Sorting by it keeps files in the order their weights give, and orders files of the same weight.
 */
export function mediaWeight(f: Pick<MediaFile, 'mainThreadMs' | 'transferBytes'>): number {
  return Math.max(f.mainThreadMs / THRESHOLDS.mainThreadMs.aBitHeavy, f.transferBytes / 1024 / THRESHOLDS.transferKB.aBitHeavy);
}

const emptyGroup = (): MediaGroup => ({count: 0, transferBytes: 0, mainThreadMs: 0, files: []});

/**
 * Splits what is not an app or a tag into the theme's code, images, videos and fonts, and finds
 * who loaded the Largest Contentful Paint image. `ownerOf` returns the piece a URL belongs to.
 */
export function themeAndMedia(pieces: Piece[], lcp: LcpInput | undefined, ownerOf: (url: string) => Piece | undefined): ThemeAndMedia {
  const result: ThemeAndMedia = {themeCode: emptyGroup(), images: emptyGroup(), videos: emptyGroup(), fonts: emptyGroup()};
  const groupOf: Record<MediaType, MediaGroup> = {image: result.images, video: result.videos, font: result.fonts};
  for (const p of pieces) {
    if (isPiece(p)) continue;
    for (const u of p.urls) {
      // Every file of a video player the theme placed (its scripts, frames and stream) is part of the video.
      const player = u.evidence === 'video-player';
      const type = player ? 'video' : mediaType(u.url, u.resourceType);
      const group = type ? groupOf[type] : p.kind === 'theme' && isCode(u.url, u.resourceType) ? result.themeCode : undefined;
      if (!group) continue;
      const g = gradePiece(u);
      group.files.push({
        url: u.url,
        ownerId: p.id,
        ownerKind: p.kind,
        resourceType: u.resourceType,
        transferBytes: u.transferBytes,
        mainThreadMs: u.mainThreadMs,
        grade: g.grade,
        ...(g.reason ? {gradeReason: g.reason} : {}),
        ...(player ? {videoPlayer: true as const} : {}),
      });
      group.count += 1;
      group.transferBytes += u.transferBytes;
      group.mainThreadMs += u.mainThreadMs;
    }
  }
  for (const group of Object.values(groupOf).concat(result.themeCode)) {
    group.files.sort((a, b) => mediaWeight(b) - mediaWeight(a) || a.url.localeCompare(b.url));
  }
  if (lcp) result.lcp = lcpElement(lcp, ownerOf);
  return result;
}

function lcpElement(lcp: LcpInput, ownerOf: (url: string) => Piece | undefined): LcpElement {
  const element: LcpElement = {type: lcp.type};
  if (lcp.label) element.label = lcp.label;
  if (!lcp.url) return element;
  element.url = lcp.url;
  const owner = ownerOf(lcp.url);
  const entry = owner?.urls.find(u => u.url === lcp.url);
  if (owner) {
    element.ownerId = owner.id;
    element.ownerKind = owner.kind;
  }
  if (entry) element.transferBytes = entry.transferBytes;
  if (entry?.evidence === 'video-player') element.videoPlayer = true;
  // Chrome reports the first frame of a video as an image.
  if (element.type === 'image' && mediaType(lcp.url, entry?.resourceType ?? '') === 'video') element.type = 'video';
  return element;
}

/** The last part of a URL's path, decoded: `hero.jpg` for `https://x.com/cdn/shop/files/hero.jpg?v=1`. */
export function fileName(url: string): string {
  try {
    const u = new URL(url);
    const last = u.pathname.split('/').filter(Boolean).pop();
    if (!last) return u.hostname;
    try {
      return decodeURIComponent(last);
    } catch {
      return last;
    }
  } catch {
    return url;
  }
}

/** The heaviest files of the section, from every group, heaviest first. */
export function heaviestMedia(m: ThemeAndMedia, count: number): MediaFile[] {
  return [...m.themeCode.files, ...m.images.files, ...m.videos.files, ...m.fonts.files]
    .sort((a, b) => mediaWeight(b) - mediaWeight(a))
    .slice(0, count);
}
