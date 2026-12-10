import {describe, expect, it} from 'vitest';
import {analyze} from '../src/analyze.js';
import {createClassifier} from '../src/attribute/classify.js';
import {parsePage} from '../src/attribute/html.js';
import {fileName, heaviestMedia, mediaType, mediaWeight} from '../src/media.js';
import {HTML, MAIN_THREAD, PAGE, RECORDS, rec} from './fixtures/store.js';

const VIDEO = 'https://cdn.shopify.com/videos/c/vp/0123456789abcdef0123456789abcdef/0123456789abcdef0123456789abcdef.HD-720p-3.0Mbps-1.mp4';
const STORE_VIDEO = 'https://www.example-store.com/cdn/shop/videos/c/vp/fedcba9876543210fedcba9876543210/fedcba9876543210fedcba9876543210.SD-480p-1.5Mbps-2.mp4';
const THEME_FONT = 'https://www.example-store.com/cdn/shop/t/12/assets/heading.woff2';
const THEME_ICON = 'https://www.example-store.com/cdn/shop/t/12/assets/icon-cart.svg';
const APP_FONT = 'https://cdn.rebuyengine.test/onsite/webfonts/icons.woff2';
const HERO = 'https://www.example-store.com/cdn/shop/files/hero.jpg?v=1&width=750';

const records = [
  ...RECORDS,
  rec(VIDEO, {resourceType: 'Media', transferSize: 2400 * 1024, initiatorUrl: PAGE}),
  rec(STORE_VIDEO, {resourceType: 'Media', transferSize: 600 * 1024, initiatorUrl: PAGE}),
  rec(THEME_FONT, {resourceType: 'Font', transferSize: 30 * 1024}),
  rec(THEME_ICON, {resourceType: 'Image', transferSize: 1024}),
  rec(APP_FONT, {resourceType: 'Font', transferSize: 90 * 1024, initiatorUrl: 'https://cdn.rebuyengine.test/onsite/js/rebuy.js?shop=example-store.myshopify.com'}),
];
const run = (lcp?: Parameters<typeof analyze>[0]['lcp']) =>
  analyze({finalUrl: PAGE, documentUrl: PAGE, html: HTML, records, mainThreadByUrl: MAIN_THREAD, inline: [], lcp});
const {themeAndMedia: media, pieces} = run({type: 'image', url: HERO, label: 'div.banner > img'});
const urls = (files: {url: string}[]) => files.map(f => f.url);

describe('mediaType', () => {
  it('trusts the type Chrome gave the request', () => {
    expect(mediaType('https://x.test/a', 'Font')).toBe('font');
    expect(mediaType('https://x.test/a', 'Media')).toBe('video');
    expect(mediaType('https://x.test/a', 'Image')).toBe('image');
  });

  it('falls back to the file name, and to Shopify video paths', () => {
    expect(mediaType('https://x.test/logo.PNG?v=1', 'Other')).toBe('image');
    expect(mediaType('https://x.test/font.woff2', 'Other')).toBe('font');
    expect(mediaType('https://x.test/clip.webm', 'Fetch')).toBe('video');
    expect(mediaType('https://cdn.shopify.com/videos/c/vp/abc/abc.m3u8', 'Fetch')).toBe('video');
    expect(mediaType('https://x.test/cdn/shop/videos/c/vp/abc/segment-1', 'XHR')).toBe('video');
    expect(mediaType('https://x.test/app.js', 'Script')).toBeUndefined();
    expect(mediaType('not a url', 'Other')).toBeUndefined();
  });
});

describe('fileName', () => {
  it('keeps the last part of the path, decoded, without the query', () => {
    expect(fileName(HERO)).toBe('hero.jpg');
    expect(fileName('https://x.test/files/Caf%C3%A9%20menu.jpg?v=2')).toBe('Café menu.jpg');
    expect(fileName('https://x.test/')).toBe('x.test');
  });
});

describe('theme and media', () => {
  it('counts Shopify videos as store content, not as the platform', () => {
    const classifier = createClassifier({pageUrl: PAGE, documentUrl: PAGE, facts: parsePage(HTML, PAGE), records});
    expect(classifier.classify(VIDEO)?.kind).toBe('content');
    expect(classifier.classify(STORE_VIDEO)?.kind).toBe('content');
  });

  it('splits the theme into code, images and fonts', () => {
    expect(urls(media.themeCode.files)).toEqual(
      expect.arrayContaining(['https://www.example-store.com/cdn/shop/t/12/assets/global.js?v=1', 'https://www.example-store.com/cdn/shop/t/12/assets/base.css?v=1']),
    );
    expect(urls(media.themeCode.files)).not.toContain(THEME_FONT);
    expect(urls(media.fonts.files)).toContain(THEME_FONT);
    expect(urls(media.images.files)).toContain(THEME_ICON);
    expect(media.themeCode.files.every(f => f.ownerKind === 'theme')).toBe(true);
  });

  it('leaves the files of apps and tags with them', () => {
    const all = [media.themeCode, media.images, media.videos, media.fonts].flatMap(g => g.files);
    expect(all.some(f => f.ownerKind === 'app' || f.ownerKind === 'tag')).toBe(false);
    expect(urls(media.fonts.files)).not.toContain(APP_FONT);
    expect(pieces.find(p => p.urls.some(u => u.url === APP_FONT))?.kind).toBe('app');
  });

  it('adds up each group from its files', () => {
    for (const g of [media.themeCode, media.images, media.videos, media.fonts]) {
      expect(g.count).toBe(g.files.length);
      expect(g.transferBytes).toBe(g.files.reduce((a, f) => a + f.transferBytes, 0));
      expect(g.mainThreadMs).toBeCloseTo(g.files.reduce((a, f) => a + f.mainThreadMs, 0));
    }
    expect(media.videos.count).toBe(2);
    expect(media.videos.transferBytes).toBe(3000 * 1024);
  });

  it('weighs each file on the app scale and lists the heaviest first', () => {
    expect(media.videos.files.map(f => [f.url, f.grade, f.gradeReason])).toEqual([
      [VIDEO, 'very-heavy', 'transfer'],
      [STORE_VIDEO, 'heavy', 'transfer'],
    ]);
    const global = media.themeCode.files.find(f => f.url.includes('global.js'))!;
    expect(global).toMatchObject({mainThreadMs: 300, grade: 'a-bit-heavy', gradeReason: 'main-thread'});
    expect(media.themeCode.files[0]).toBe(global);
    const weights = heaviestMedia(media, 10).map(mediaWeight);
    expect(weights).toEqual([...weights].sort((a, b) => b - a));
    expect(heaviestMedia(media, 2).map(f => f.url)).toEqual([VIDEO, STORE_VIDEO]);
  });

  it('names who loaded the largest element and how much it weighs', () => {
    expect(media.lcp).toEqual({type: 'image', label: 'div.banner > img', url: HERO, ownerId: 'content', ownerKind: 'content', transferBytes: 120 * 1024});
  });

  it('calls a video a video, although Chrome reports its first frame as an image', () => {
    expect(run({type: 'image', url: VIDEO}).themeAndMedia.lcp).toMatchObject({type: 'video', transferBytes: 2400 * 1024, ownerKind: 'content'});
  });

  it('keeps text as text, with its label, and leaves out the LCP when there is none', () => {
    expect(run({type: 'text', label: 'Free shipping over 50 €'}).themeAndMedia.lcp).toEqual({type: 'text', label: 'Free shipping over 50 €'});
    expect(run().themeAndMedia.lcp).toBeUndefined();
  });

  it('moves a video player placed by the theme to the videos, out of the verdict', () => {
    const PLAYER = 'https://player.vimeo.com/progressive_redirect/playback/1/rendition/720p/file.mp4';
    const STREAM = 'https://download-video-ak.vimeocdn.com/v3-1/playback/abc/file.mp4';
    const SCRIPT = 'https://www.youtube.com/iframe_api';
    const withPlayer = [
      ...RECORDS,
      rec(PLAYER, {resourceType: 'Other', transferSize: 1024, initiatorUrl: PAGE}),
      rec(STREAM, {resourceType: 'Media', transferSize: 4300 * 1024, initiatorUrl: PLAYER}),
      rec(SCRIPT, {resourceType: 'Script', transferSize: 8 * 1024, initiatorUrl: PAGE}),
    ];
    const r = analyze({finalUrl: PAGE, documentUrl: PAGE, html: HTML, records: withPlayer, mainThreadByUrl: MAIN_THREAD, inline: []});
    const without = analyze({finalUrl: PAGE, documentUrl: PAGE, html: HTML, records: RECORDS, mainThreadByUrl: MAIN_THREAD, inline: []});
    expect(r.pieces.some(p => /vimeo|youtube/i.test(p.name))).toBe(false);
    expect(r.verdict).toBe(without.verdict);
    const videos = r.themeAndMedia.videos.files;
    expect(urls(videos)).toEqual(expect.arrayContaining([STREAM, PLAYER, SCRIPT]));
    expect(videos.find(f => f.url === STREAM)).toMatchObject({ownerKind: 'theme', grade: 'very-heavy', gradeReason: 'transfer', videoPlayer: true});
    expect(urls(r.themeAndMedia.themeCode.files)).not.toContain(SCRIPT);
    const lcp = analyze({finalUrl: PAGE, documentUrl: PAGE, html: HTML, records: withPlayer, mainThreadByUrl: MAIN_THREAD, inline: [], lcp: {type: 'image', url: STREAM}});
    expect(lcp.themeAndMedia.lcp).toMatchObject({type: 'video', ownerKind: 'theme', videoPlayer: true});
  });

  it('does not change the verdict or the totals', () => {
    const without = analyze({finalUrl: PAGE, documentUrl: PAGE, html: HTML, records: RECORDS, mainThreadByUrl: MAIN_THREAD, inline: []});
    const withMedia = analyze({finalUrl: PAGE, documentUrl: PAGE, html: HTML, records: RECORDS, mainThreadByUrl: MAIN_THREAD, inline: [], lcp: {type: 'image', url: HERO}});
    expect(withMedia.verdict).toBe(without.verdict);
    expect(withMedia.totals).toEqual(without.totals);
  });
});
