import {describe, expect, it} from 'vitest';
import {
  createClassifier,
  extensionFolderName,
  nameTokens,
  normalizeUrl,
  prettifyHandle,
  unwrapProxy,
} from '../src/attribute/classify.js';
import {parsePage} from '../src/attribute/html.js';
import type {NetRecord} from '../src/types.js';
import {HTML, PAGE, RECORDS} from './fixtures/store.js';

const facts = parsePage(HTML, PAGE);
const classifier = createClassifier({pageUrl: PAGE, documentUrl: PAGE, facts, records: RECORDS});
const who = (url: string, record?: NetRecord) => {
  const a = classifier.classify(url, record);
  return a && {id: a.id, kind: a.kind, evidence: a.evidence};
};

describe('theme, store and Shopify', () => {
  it.each([
    ['https://www.example-store.com/cdn/shop/t/12/assets/global.js?v=1', 'theme'],
    ['https://cdn.shopify.com/s/files/1/0123/4567/t/12/assets/theme.js?v=9', 'theme'],
    ['https://cdn.shopify.com/s/files/1/0123/4567/t/3/compiled_assets/scripts.js', 'theme'],
    ['https://cdn.shopify.com/oxygen-v2/50235/77992/161580/5295433/assets/root-C6MkMuiP.js', 'theme'],
    ['https://www.example-store.com/cdn/shop/files/hero.jpg?v=1&width=750', 'content'],
    ['https://www.example-store.com/cdn/shop/products/shoe.jpg', 'content'],
    ['https://cdn.shopify.com/s/files/1/0123/4567/files/logo.png', 'content'],
    ['https://www.example-store.com/cdn/shopifycloud/storefront/assets/storefront/load_feature-ed94c51f.js', 'shopify'],
    ['https://cdn.shopify.com/shopifycloud/shop-js/modules/v2/loader.init-shop-cart-sync.en.esm.js', 'shopify'],
    ['https://www.example-store.com/cdn/wpm/b9f42d0f0w691f1cc1p4e742213m993a529cm.js', 'shopify'],
    ['https://monorail-edge.shopifysvc.com/v1/produce', 'shopify'],
    ['https://example-store.myshopify.com/cart.js', 'shopify'],
    ['https://www.example-store.com/cart.js', 'shopify'],
    [PAGE, 'page'],
    ['Unattributable', 'browser'],
  ])('%s → %s', (url, kind) => {
    expect(who(url)?.kind).toBe(kind);
  });

  it('ignores Lighthouse and browser extensions', () => {
    expect(who('_lighthouse-eval.js')).toBeNull();
    expect(who('chrome-extension://abc/content.js')).toBeNull();
  });
});

describe('apps', () => {
  it('claims URLs found inside an app block, and the rest of that vendor', () => {
    expect(who('https://static.klaviyo.com/onsite/js/AbCdEf/klaviyo.js?company_id=AbCdEf')).toEqual({
      id: 'app:klaviyo-email-marketing-sms',
      kind: 'app',
      evidence: 'app-block',
    });
    expect(who('https://static.klaviyo.com/onsite/js/sharedUtils.7d86219d9e5b9.js?cb=2')?.id).toBe('app:klaviyo-email-marketing-sms');
  });

  it('maps theme app extensions by the id found in the block', () => {
    expect(who('https://cdn.shopify.com/extensions/019a0000-1111-7222-8333-444455556666/judgeme-891/assets/widget.js')).toEqual({
      id: 'app:judge-me-reviews',
      kind: 'app',
      evidence: 'extension',
    });
  });

  it('places app embed scripts outside blocks by what they load', () => {
    const loader = 'https://cdn.shopify.com/extensions/01a237ba-7eb0-7ece-87ac-bb1a85658666/test-sms-76/assets/sdk-embed-script-loader.js';
    expect(who(loader)?.id).toBe('app:postscript-sms-marketing');
    // And what the embed loads inherits it.
    expect(who('https://sdk.postscript.test/sdk.bundle.js?shopId=1')?.id).toBe('app:postscript-sms-marketing');
  });

  it('places app embed scripts outside blocks by file name', () => {
    const consent = 'https://cdn.shopify.com/extensions/01a241aa-5e88-7de8-bc3f-acbfc59d7ef8/gdpr-backpack-990/assets/consentmo_cookie_consent.js';
    expect(who(consent)).toMatchObject({id: 'app:consentmo-gdpr', evidence: 'name-match'});
  });

  it('keeps extensions it cannot place as their own piece', () => {
    const a = classifier.classify('https://cdn.shopify.com/extensions/01a23db7-4ca9-7b3e-8f42-8a920fa34f58/2026-12-03-21-01-49-UTC--ab2f07a/assets/loader.js');
    expect(a).toMatchObject({kind: 'app', name: 'App extension 01a23db7', blockPattern: '*/extensions/01a23db7-4ca9-7b3e-8f42-8a920fa34f58/*'});
  });

  it('links a vendor to the only app whose name matches', () => {
    expect(who('https://cdn.rebuyengine.test/onsite/js/rebuy.js?shop=example-store.myshopify.com')).toEqual({
      id: 'app:rebuy-personalization-engine',
      kind: 'app',
      evidence: 'name-match',
    });
    expect(who('https://cdn.rebuyengine.test/onsite/js/vendor-jquery.53df180bd66c5f6b1c1f.js')?.id).toBe('app:rebuy-personalization-engine');
  });

  it('treats ScriptTag URLs as apps, unwrapping the Shopify proxy', () => {
    expect(who('https://widgets.oldreviews.test/loader.js?shop=example-store.myshopify.com')).toEqual({
      id: 'scripttag:oldreviews.test',
      kind: 'app',
      evidence: 'scripttag',
    });
    expect(
      who('https://cdn.shopify.com/proxy/0123456789abcdef0123456789abcdef/apps.bundlecraft.test/embed.js?shop=example-store.myshopify.com&sp-cache-control=x'),
    ).toMatchObject({id: 'scripttag:bundlecraft.test', evidence: 'scripttag'});
  });

  it('recognises app proxies on the store domain', () => {
    const a = classifier.classify('https://www.example-store.com/apps/loyalty/v1/config');
    expect(a).toMatchObject({id: 'proxy:loyalty', kind: 'app', evidence: 'app-proxy'});
  });
});

describe('web pixels', () => {
  it('splits app pixels, custom pixels and Shopify pixels', () => {
    expect(who('https://www.example-store.com/web-pixels@9f42d0f0w/web-pixel-111@abc/sandbox/worker.modern.js')).toEqual({
      id: 'pixel:111',
      kind: 'app',
      evidence: 'web-pixel',
    });
    expect(who('https://www.example-store.com/web-pixels@9f42d0f0w/custom/web-pixel-222@1/sandbox/modern/')?.kind).toBe('tag');
    expect(who('https://www.example-store.com/web-pixels@9f42d0f0w/web-pixel-shopify-app-pixel@0540/sandbox/worker.modern.js')?.kind).toBe('shopify');
  });

  it('gives requests made inside a pixel sandbox to that pixel, but not main-frame time', () => {
    const inPixel = RECORDS.find(r => r.url.includes('fbevents.js'))!;
    expect(who(inPixel.url, inPixel)?.id).toBe('pixel:222');
    // Without the request (main-thread time by URL), it is the vendor.
    expect(who(inPixel.url)).toMatchObject({kind: 'tag', evidence: 'third-party-web'});
  });
});

describe('third parties', () => {
  it('names known vendors with third-party-web', () => {
    expect(who('https://www.googletagmanager.com/gtm.js?id=GTM-TEST')).toEqual({
      id: 'tag:google tag manager',
      kind: 'tag',
      evidence: 'third-party-web',
    });
  });

  it('names unknown hosts loaded by a tag manager after their own domain', () => {
    expect(who('https://cdn.unknown-vendor.test/tag.js')).toEqual({id: 'tag:unknown-vendor.test', kind: 'tag', evidence: 'host'});
  });

  it('gives unknown hosts to the app that loaded them', () => {
    const records: NetRecord[] = [
      {url: 'https://cdn.some-app.test/app.js', resourceType: 'Script', statusCode: 200, failed: false, transferSize: 1},
      {url: 'https://api.helper-host.test/x.js', resourceType: 'Script', statusCode: 200, failed: false, transferSize: 1, initiatorUrl: 'https://cdn.some-app.test/app.js'},
    ];
    const c = createClassifier({
      pageUrl: PAGE,
      documentUrl: PAGE,
      facts: parsePage('<!-- BEGIN app block: shopify://apps/some-app/blocks/x/1 --><script src="https://cdn.some-app.test/app.js"></script><!-- END app block -->', PAGE),
      records,
    });
    expect(c.classify('https://api.helper-host.test/x.js')).toMatchObject({id: 'app:some-app', evidence: 'initiator'});
  });

  it('falls back to the domain when nothing else is known', () => {
    const c = createClassifier({pageUrl: PAGE, documentUrl: PAGE, facts, records: []});
    expect(c.classify('https://pixel.lonely-vendor.test/p.js')).toMatchObject({id: 'tag:lonely-vendor.test', evidence: 'host'});
  });

  it('never claims a whole shared CDN for one app', () => {
    const c = createClassifier({
      pageUrl: PAGE,
      documentUrl: PAGE,
      facts: parsePage(
        '<!-- BEGIN app block: shopify://apps/some-app/blocks/x/1 --><script src="https://d111.cloudfront.net/app.js"></script><!-- END app block -->',
        PAGE,
      ),
      records: [],
    });
    expect(c.classify('https://d111.cloudfront.net/other.js')?.id).toBe('app:some-app');
    expect(c.classify('https://d222.cloudfront.net/other.js')?.id).toBe('tag:d222.cloudfront.net');
  });

  it('does not link a vendor when two apps claim it', () => {
    const c = createClassifier({
      pageUrl: PAGE,
      documentUrl: PAGE,
      facts: parsePage(
        '<!-- BEGIN app block: shopify://apps/one/blocks/x/1 --><script src="https://cdn.shared-vendor.test/a.js"></script><!-- END app block -->' +
          '<!-- BEGIN app block: shopify://apps/two/blocks/x/2 --><script src="https://cdn.shared-vendor.test/b.js"></script><!-- END app block -->',
        PAGE,
      ),
      records: [],
    });
    expect(c.classify('https://cdn.shared-vendor.test/a.js')?.id).toBe('app:one');
    expect(c.classify('https://cdn.shared-vendor.test/c.js')?.kind).toBe('tag');
  });
});

describe('public library CDNs', () => {
  const APP = 'https://cdn.wishlist-app.test/loader.js';
  const GTM = 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST';
  const THEME = 'https://www.example-store.com/cdn/shop/t/12/assets/theme.js';
  const FONTS = 'https://fonts.googleapis.com/css2?family=Inter';
  const rec = (url: string, initiatorUrl?: string): NetRecord => ({url, resourceType: 'Script', statusCode: 200, failed: false, transferSize: 1, initiatorUrl});
  const c = createClassifier({
    pageUrl: PAGE,
    documentUrl: PAGE,
    facts: parsePage(
      '<!-- BEGIN app block: shopify://apps/wishlist-app/blocks/x/1 --><script src="https://cdn.wishlist-app.test/loader.js"></script>' +
        '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/wishlist-styles@1/main.css"><!-- END app block -->',
      PAGE,
    ),
    records: [
      rec(APP),
      rec(GTM),
      rec(THEME),
      rec('https://cdn.jsdelivr.net/npm/@splidejs/splide@4/dist/js/splide.min.js', PAGE),
      rec('https://unpkg.com/swiper@11/swiper-bundle.min.js', THEME),
      rec('https://cdn.jsdelivr.net/npm/@appmate/wishlist@5/wishlist-app.js', APP),
      rec(FONTS, APP),
      rec('https://fonts.gstatic.com/s/inter/v20/inter.woff2', FONTS),
      rec('https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.0.0/crypto-js.min.js', GTM),
      rec('https://ajax.googleapis.com/ajax/libs/jquery/3.7.1/jquery.min.js', 'webpack://bundle/./src/index.js'),
    ],
  });

  it('gives a library loaded by the page or the theme to the theme', () => {
    expect(c.classify('https://cdn.jsdelivr.net/npm/@splidejs/splide@4/dist/js/splide.min.js')).toMatchObject({id: 'theme', kind: 'theme', evidence: 'initiator'});
    expect(c.classify('https://unpkg.com/swiper@11/swiper-bundle.min.js')).toMatchObject({id: 'theme', evidence: 'initiator'});
  });

  it('gives a library loaded by an app or a tag to it, and blocks only that file', () => {
    expect(c.classify('https://cdn.jsdelivr.net/npm/@appmate/wishlist@5/wishlist-app.js')).toMatchObject({
      id: 'app:wishlist-app',
      evidence: 'initiator',
      blockPattern: '*://cdn.jsdelivr.net/npm/@appmate/wishlist@5/wishlist-app.js',
    });
    // A font, through the stylesheet the app loaded.
    expect(c.classify('https://fonts.gstatic.com/s/inter/v20/inter.woff2')?.id).toBe('app:wishlist-app');
    expect(c.classify('https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.0.0/crypto-js.min.js')).toMatchObject({id: 'tag:google tag manager', evidence: 'initiator'});
  });

  it('keeps the name of the CDN when nothing says who loaded the file', () => {
    expect(c.classify('https://ajax.googleapis.com/ajax/libs/jquery/3.7.1/jquery.min.js')).toMatchObject({id: 'tag:google cdn', kind: 'tag'});
    expect(c.classify('https://cdn.jsdelivr.net/npm/lone-library@1/index.js')).toMatchObject({id: 'tag:jsdelivr cdn', kind: 'tag'});
  });

  it('lets an app block claim its own file on the CDN, not the rest of it', () => {
    expect(c.classify('https://cdn.jsdelivr.net/npm/wishlist-styles@1/main.css')?.id).toBe('app:wishlist-app');
    expect(c.classify('https://cdn.jsdelivr.net/npm/other-library@2/index.js')?.id).toBe('tag:jsdelivr cdn');
  });
});

describe('video players', () => {
  const APP = 'https://cdn.video-gallery.test/app.js';
  const GTM = 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST';
  const THEME = 'https://www.example-store.com/cdn/shop/t/12/assets/theme.js';
  const YT_API = 'https://www.youtube.com/iframe_api';
  const YT_WIDGET = 'https://www.youtube.com/s/player/98ec7f09/www-widgetapi.vflset/www-widgetapi.js';
  const VIMEO = 'https://player.vimeo.com/progressive_redirect/playback/1/rendition/720p/file.mp4';
  const VIMEO_STREAM = 'https://download-video-ak.vimeocdn.com/v3-1/playback/abc/file.mp4';
  const rec = (url: string, initiatorUrl?: string, resourceType = 'Script'): NetRecord => ({url, resourceType, statusCode: 200, failed: false, transferSize: 1, initiatorUrl});
  const c = createClassifier({
    pageUrl: PAGE,
    documentUrl: PAGE,
    facts: parsePage(
      '<!-- BEGIN app block: shopify://apps/video-gallery/blocks/x/1 --><script src="https://cdn.video-gallery.test/app.js"></script>' +
        '<iframe src="https://www.youtube.com/embed/APPVIDEO"></iframe><!-- END app block -->',
      PAGE,
    ),
    records: [
      rec(APP),
      rec(GTM),
      rec(THEME),
      rec(YT_API, PAGE),
      rec(YT_WIDGET, YT_API),
      rec('https://cdn.player-helper.test/helper.js', YT_WIDGET),
      rec(VIMEO, PAGE, 'Other'),
      rec(VIMEO_STREAM, VIMEO, 'Media'),
      rec('https://i.ytimg.com/vi/THEMEVIDEO/hqdefault.jpg', THEME, 'Image'),
      rec('https://www.youtube.com/embed/APPVIDEO', PAGE, 'Document'),
      rec('https://www.youtube.com/embed/THEMEVIDEO', PAGE, 'Document'),
      rec('https://player.vimeo.com/video/2', APP, 'Document'),
      rec('https://fast.wistia.com/assets/external/E-v1.js', GTM),
    ],
  });

  it('gives a player placed by the page or the theme to the theme, with everything it loads', () => {
    for (const url of [YT_API, YT_WIDGET, VIMEO, VIMEO_STREAM, 'https://i.ytimg.com/vi/THEMEVIDEO/hqdefault.jpg', 'https://www.youtube.com/embed/THEMEVIDEO']) {
      expect(c.classify(url), url).toMatchObject({id: 'theme', kind: 'theme', evidence: 'video-player'});
    }
    // An unknown host the theme's player loads is part of that video.
    expect(c.classify('https://cdn.player-helper.test/helper.js')).toMatchObject({id: 'theme', evidence: 'video-player'});
  });

  it('gives a player loaded by an app to that app', () => {
    expect(c.classify('https://player.vimeo.com/video/2')).toMatchObject({id: 'app:video-gallery', kind: 'app', evidence: 'initiator'});
  });

  it('lets an app block claim its own player, not the whole video service', () => {
    expect(c.classify('https://www.youtube.com/embed/APPVIDEO')).toMatchObject({id: 'app:video-gallery', evidence: 'app-block'});
    expect(c.classify('https://www.youtube.com/embed/THEMEVIDEO')?.id).toBe('theme');
  });

  it('keeps the name of the player when a tag manager or nothing known loaded it', () => {
    expect(c.classify('https://fast.wistia.com/assets/external/E-v1.js')).toMatchObject({id: 'tag:wistia', kind: 'tag'});
    expect(c.classify('https://www.youtube.com/embed/LONE')).toMatchObject({id: 'tag:youtube', kind: 'tag', evidence: 'third-party-web'});
  });
});

describe('helpers', () => {
  it('unwraps proxied URLs', () => {
    expect(unwrapProxy('https://cdn.shopify.com/proxy/0123456789abcdef0123/apps.x.test/a.js?b=1')).toBe('https://apps.x.test/a.js?b=1');
    expect(unwrapProxy('https://cdn.shopify.com/s/files/a.js')).toBe('https://cdn.shopify.com/s/files/a.js');
  });

  it('normalises URLs for matching', () => {
    expect(normalizeUrl('//Example.com/A.js?x=1#y')).toBe('example.com/a.js');
  });

  it('prettifies handles and extension folders', () => {
    expect(prettifyHandle('judge-me-reviews')).toBe('Judge Me Reviews');
    expect(prettifyHandle('klaviyo-email-marketing-sms')).toBe('Klaviyo Email Marketing SMS');
    expect(prettifyHandle('consentmo-gdpr')).toBe('Consentmo GDPR');
    expect(extensionFolderName('restockrocket-656')).toBe('restockrocket');
    expect(extensionFolderName('2026-12-03-21-01-49-UTC--ab2f07a')).toBeUndefined();
    expect(extensionFolderName('0.24.0')).toBeUndefined();
  });

  it('keeps only distinctive words for name matching', () => {
    expect(nameTokens('klaviyo-email-marketing-sms')).toEqual(['klaviyo']);
    expect(nameTokens('sdk-embed-script-loader')).toEqual([]);
  });
});
