/**
 * A synthetic Online Store 2.0 page that reproduces the patterns Gambit reads.
 * The structure mirrors what real storefronts serve; the names, ids and URLs are made up
 * (example vendors on .test / example domains), except for well-known vendor hosts that
 * third-party-web must recognise.
 */
import type {NetRecord} from '../../src/types.js';

export const PAGE = 'https://www.example-store.com/';

export const HTML = `<!doctype html>
<html><head>
<script>var Shopify = Shopify || {};
Shopify.shop = "example-store.myshopify.com";
Shopify.theme = {"name":"Production","id":140000000001,"schema_name":"Dawn","schema_version":"15.3.0","theme_store_id":887,"role":"main"};
</script>
<link href="//www.example-store.com/cdn/shop/t/12/assets/base.css?v=1" rel="stylesheet">
<script src="//www.example-store.com/cdn/shop/t/12/assets/global.js?v=1" defer></script>
<script>(function() {
  var isLoaded = false;
  function asyncLoad() {
    if (isLoaded) return;
    isLoaded = true;
    var urls = ["https:\\/\\/widgets.oldreviews.test\\/loader.js?shop=example-store.myshopify.com","\\/\\/cdn.shopify.com\\/proxy\\/0123456789abcdef0123456789abcdef\\/apps.bundlecraft.test\\/embed.js?shop=example-store.myshopify.com\\u0026sp-cache-control=x"];
    for (var i = 0; i < urls.length; i++) {
      var s = document.createElement('script');
      s.src = urls[i];
      document.head.appendChild(s);
    }
  };
  window.addEventListener('load', asyncLoad, false);
})();</script>
<script id="web-pixels-manager-setup">(function e(e,d,r,n,o){})({shopId: 1, webPixelsConfigList: [{"id":"111","configuration":"{\\"pixel_id\\":\\"1\\"}","eventPayloadVersion":"v1","runtimeContext":"STRICT","scriptVersion":"abc","type":"APP","apiClientId":4242,"privacyPurposes":["ANALYTICS"]},{"id":"222","configuration":"{}","eventPayloadVersion":"v1","runtimeContext":"LAX","scriptVersion":"1","type":"CUSTOM","privacyPurposes":["MARKETING"]},{"id":"shopify-app-pixel","configuration":"{}","eventPayloadVersion":"v1","runtimeContext":"STRICT","scriptVersion":"0540","apiClientId":"shopify-pixel","type":"APP"}], isMerchantRequest: false});</script>
<!-- BEGIN app block: shopify://apps/klaviyo-email-marketing-sms/blocks/klaviyo-onsite-embed/2632fe16-c075-4321-a88b-50b567f42507 -->
<script async src="https://static.klaviyo.com/onsite/js/AbCdEf/klaviyo.js?company_id=AbCdEf"></script>
<script>window.klaviyoConfig = {"apiUrl":"https:\\/\\/a.klaviyo.com\\/"};</script>
<!-- END app block -->
<!-- BEGIN app block: shopify://apps/judge-me-reviews/blocks/judgeme_core/61ccd3b1-a9f2-4160-9fe9-4fec8413e5d8 -->
<script>
  window.jdgm = window.jdgm || {};
  jdgm.settings = {"widget": true};
  for (var i = 0; i < 3; i++) { jdgm.work = i; }
</script>
<link rel="stylesheet" href="https://cdn.shopify.com/extensions/019a0000-1111-7222-8333-444455556666/judgeme-891/assets/judgeme.css">
<!-- BEGIN app snippet: settings --><!-- END app snippet -->
<!-- END app block -->
<!-- BEGIN app block: shopify://apps/rebuy-personalization-engine/blocks/rebuy-global-embed/a26ae9b9-933b-40bf-bbc6-bf1220bbc4dc -->
<script>window.Rebuy = window.Rebuy || {};</script>
<!-- END app block -->
<!-- BEGIN app block: shopify://apps/postscript-sms-marketing/blocks/sdk/019be67b-1a2f-7589-97a3-72f1751f443e -->
<script>window.postscript = {"shopId": 1};</script>
<!-- END app block -->
<!-- BEGIN app block: shopify://apps/consentmo-gdpr/blocks/gdpr_cookie_consent/4fbe573f-a377-4fea-9801-3ee0858cae41 -->
<script>var csm = {"api":"https:\/\/app.consentmo.test"}; var isUrl = function (s) { return /^https?:\/\//i.test(s); };</script>
<!-- END app block -->
<script src="https://cdn.shopify.com/extensions/01a237ba-7eb0-7ece-87ac-bb1a85658666/test-sms-76/assets/sdk-embed-script-loader.js" defer></script>
<script src="https://cdn.shopify.com/extensions/01a241aa-5e88-7de8-bc3f-acbfc59d7ef8/gdpr-backpack-990/assets/consentmo_cookie_consent.js" defer></script>
<script src="https://cdn.shopify.com/extensions/01a23db7-4ca9-7b3e-8f42-8a920fa34f58/2026-12-03-21-01-49-UTC--ab2f07a/assets/loader.js" defer></script>
</head>
<body>
<script>
  (function () {
    var script = document.createElement('script');
    script.src = 'https://cdn.rebuyengine.test/onsite/js/rebuy.js?shop=example-store.myshopify.com';
    document.head.appendChild(script);
  })();
</script>
</body></html>`;

export const rec = (url: string, extra: Partial<NetRecord> = {}): NetRecord => ({
  url,
  resourceType: 'Script',
  statusCode: 200,
  failed: false,
  transferSize: 10 * 1024,
  target: 'page',
  frameId: 'MAIN',
  ...extra,
});

export const RECORDS: NetRecord[] = [
  rec(PAGE, {resourceType: 'Document', transferSize: 80 * 1024}),
  rec('https://www.example-store.com/cdn/shop/t/12/assets/base.css?v=1', {resourceType: 'Stylesheet', initiatorUrl: PAGE}),
  rec('https://www.example-store.com/cdn/shop/t/12/assets/global.js?v=1', {initiatorUrl: PAGE}),
  rec('https://www.example-store.com/cdn/shop/files/hero.jpg?v=1&width=750', {resourceType: 'Image', transferSize: 120 * 1024, initiatorUrl: PAGE}),
  rec('https://www.example-store.com/cdn/shopifycloud/storefront/assets/storefront/load_feature-ed94c51f.js', {initiatorUrl: PAGE}),
  rec('https://www.example-store.com/cdn/wpm/b9f42d0f0w691f1cc1p4e742213m993a529cm.js', {initiatorUrl: PAGE}),
  // Web pixels: an app pixel in a worker, a custom pixel in its sandbox iframe, Shopify's own pixel.
  rec('https://www.example-store.com/web-pixels@9f42d0f0w/web-pixel-111@abc/sandbox/worker.modern.js', {target: 'worker', frameId: undefined, initiatorUrl: PAGE}),
  rec('https://www.example-store.com/web-pixels@9f42d0f0w/custom/web-pixel-222@1/sandbox/modern/', {resourceType: 'Document', frameId: 'PIXEL222', target: 'iframe'}),
  rec('https://connect.facebook.net/en_US/fbevents.js', {frameId: 'PIXEL222', target: 'iframe', transferSize: 100 * 1024}),
  rec('https://www.example-store.com/web-pixels@9f42d0f0w/web-pixel-shopify-app-pixel@0540/sandbox/worker.modern.js', {target: 'worker', frameId: undefined}),
  // Klaviyo: block URL, then more files from the same vendor.
  rec('https://static.klaviyo.com/onsite/js/AbCdEf/klaviyo.js?company_id=AbCdEf', {initiatorUrl: PAGE}),
  rec('https://static.klaviyo.com/onsite/js/sharedUtils.7d86219d9e5b9.js?cb=2', {initiatorUrl: 'https://static.klaviyo.com/onsite/js/AbCdEf/klaviyo.js?company_id=AbCdEf'}),
  // Judge.me: extension id inside its block.
  rec('https://cdn.shopify.com/extensions/019a0000-1111-7222-8333-444455556666/judgeme-891/assets/judgeme.css', {resourceType: 'Stylesheet', initiatorUrl: PAGE}),
  rec('https://cdn.shopify.com/extensions/019a0000-1111-7222-8333-444455556666/judgeme-891/assets/widget.js', {initiatorUrl: PAGE}),
  // Postscript: embed script outside the block, loads its vendor SDK.
  rec('https://cdn.shopify.com/extensions/01a237ba-7eb0-7ece-87ac-bb1a85658666/test-sms-76/assets/sdk-embed-script-loader.js', {initiatorUrl: PAGE}),
  rec('https://sdk.postscript.test/sdk.bundle.js?shopId=1', {initiatorUrl: 'https://cdn.shopify.com/extensions/01a237ba-7eb0-7ece-87ac-bb1a85658666/test-sms-76/assets/sdk-embed-script-loader.js'}),
  // Consentmo: embed script outside the block, matched by its file name.
  rec('https://cdn.shopify.com/extensions/01a241aa-5e88-7de8-bc3f-acbfc59d7ef8/gdpr-backpack-990/assets/consentmo_cookie_consent.js', {initiatorUrl: PAGE}),
  // An extension Gambit cannot place: folder is a date, file name says nothing.
  rec('https://cdn.shopify.com/extensions/01a23db7-4ca9-7b3e-8f42-8a920fa34f58/2026-12-03-21-01-49-UTC--ab2f07a/assets/loader.js', {initiatorUrl: PAGE}),
  // Rebuy: loaded by inline theme code, matched by name; its own files follow.
  rec('https://cdn.rebuyengine.test/onsite/js/rebuy.js?shop=example-store.myshopify.com', {initiatorUrl: PAGE}),
  rec('https://cdn.rebuyengine.test/onsite/js/vendor-jquery.53df180bd66c5f6b1c1f.js', {initiatorUrl: 'https://cdn.rebuyengine.test/onsite/js/rebuy.js?shop=example-store.myshopify.com'}),
  // ScriptTags: a dead one (404) and one through Shopify's proxy.
  rec('https://widgets.oldreviews.test/loader.js?shop=example-store.myshopify.com', {statusCode: 404, transferSize: 300, initiatorUrl: PAGE}),
  rec('https://cdn.shopify.com/proxy/0123456789abcdef0123456789abcdef/apps.bundlecraft.test/embed.js?shop=example-store.myshopify.com&sp-cache-control=x', {initiatorUrl: PAGE}),
  // Third parties: a known tag manager, a tag it loads, and an unknown host it loads.
  rec('https://www.googletagmanager.com/gtm.js?id=GTM-TEST', {initiatorUrl: PAGE, transferSize: 120 * 1024}),
  rec('https://cdn.unknown-vendor.test/tag.js', {initiatorUrl: 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST'}),
  rec('https://code.jquery.com/jquery-3.4.1.min.js', {initiatorUrl: PAGE}),
  // App proxy on the store domain.
  rec('https://www.example-store.com/apps/loyalty/v1/config', {resourceType: 'Fetch', initiatorUrl: PAGE}),
];

export const MAIN_THREAD = new Map<string, number>([
  [PAGE, 900],
  ['https://www.example-store.com/cdn/shop/t/12/assets/global.js?v=1', 300],
  ['https://www.example-store.com/cdn/wpm/b9f42d0f0w691f1cc1p4e742213m993a529cm.js', 400],
  ['https://static.klaviyo.com/onsite/js/AbCdEf/klaviyo.js?company_id=AbCdEf', 250],
  ['https://static.klaviyo.com/onsite/js/sharedUtils.7d86219d9e5b9.js?cb=2', 350],
  ['https://cdn.rebuyengine.test/onsite/js/rebuy.js?shop=example-store.myshopify.com', 700],
  ['https://cdn.rebuyengine.test/onsite/js/vendor-jquery.53df180bd66c5f6b1c1f.js', 400],
  ['https://www.googletagmanager.com/gtm.js?id=GTM-TEST', 1200],
  ['https://cdn.unknown-vendor.test/tag.js', 60],
  ['https://connect.facebook.net/en_US/fbevents.js', 0.5],
  ['Unattributable', 500],
  ['_lighthouse-eval.js', 999],
]);
