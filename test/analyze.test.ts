import {describe, expect, it} from 'vitest';
import {analyze} from '../src/analyze.js';
import {detectLibrary} from '../src/leftovers.js';
import {estimate, impactCandidates, median} from '../src/impact.js';
import {HTML, MAIN_THREAD, PAGE, RECORDS} from './fixtures/store.js';

function inlineLineOf(snippet: string): number {
  return HTML.slice(0, HTML.indexOf(snippet)).split('\n').length;
}

const analysis = analyze({
  finalUrl: PAGE,
  documentUrl: PAGE,
  html: HTML,
  records: RECORDS,
  mainThreadByUrl: MAIN_THREAD,
  inline: [
    // Inline script inside the Judge.me block, and one in the theme's own markup.
    {line: inlineLineOf('jdgm.settings'), column: 3, ms: 120},
    {line: inlineLineOf("var script = document.createElement('script')"), column: 5, ms: 40},
  ],
});
const piece = (id: string) => analysis.pieces.find(p => p.id === id);

describe('analyze', () => {
  it('gives the share of processor time that apps and tags take together', () => {
    const apps = analysis.pieces.filter(p => p.kind === 'app' || p.kind === 'tag').reduce((a, p) => a + p.mainThreadMs, 0);
    expect(Math.abs(analysis.totals.appsPercent - (apps / analysis.totals.mainThreadMs) * 100)).toBeLessThan(1);
  });

  it('adds up main-thread time, without Lighthouse itself', () => {
    const expected = [...MAIN_THREAD].filter(([u]) => u !== '_lighthouse-eval.js').reduce((a, [, v]) => a + v, 0) + 120 + 40;
    expect(analysis.totals.mainThreadMs).toBeCloseTo(expected, 5);
    expect(analysis.totals.requests).toBe(RECORDS.length);
  });

  it('measures each app by its own requests and time', () => {
    const rebuy = piece('app:rebuy-personalization-engine')!;
    expect(rebuy.mainThreadMs).toBe(1100);
    expect(rebuy.requests).toBe(2);
    expect(rebuy.grade).toBe('very-heavy');
    expect(piece('app:klaviyo-email-marketing-sms')!.mainThreadMs).toBe(600);
  });

  it('gives inline scripts inside an app block to that app', () => {
    const judge = piece('app:judge-me-reviews')!;
    expect(judge.mainThreadMs).toBe(120);
    expect(piece('page')!.mainThreadMs).toBe(900 + 40);
  });

  it('gives the inline scripts Shopify prints to Shopify', () => {
    const html = [
      '<html><head>',
      '<script data-source-attribution="shopify.dynamic_checkout.dynamic.init">',
      '  window.checkoutButtons = 1;',
      '</script>',
      "<script>document.write('<script>');",
      '  var themeCode = 2;</script>',
      '</head><body>',
      '<script>(function(){var wpmLoader=function(){',
      '  return 3;',
      '}})();</script>',
      '</body></html>',
    ].join('\n');
    const line = (snippet: string) => html.slice(0, html.indexOf(snippet)).split('\n').length;
    const a = analyze({
      finalUrl: PAGE,
      documentUrl: PAGE,
      html,
      records: [],
      mainThreadByUrl: new Map(),
      inline: [
        {line: line('window.checkoutButtons'), column: 3, ms: 100},
        {line: line('var themeCode'), column: 3, ms: 20},
        {line: line('return 3'), column: 3, ms: 300},
      ],
    });
    expect(a.pieces.find(p => p.id === 'shopify')?.mainThreadMs).toBe(400);
    expect(a.pieces.find(p => p.id === 'page')?.mainThreadMs).toBe(20);
  });

  it('lists every installed app block, even with nothing measured', () => {
    expect(piece('app:postscript-sms-marketing')).toBeDefined();
    expect(piece('app:consentmo-gdpr')).toBeDefined();
  });

  it('builds blocking patterns for impact runs', () => {
    expect(piece('app:judge-me-reviews')!.blockPatterns).toEqual(['*/extensions/019a0000-1111-7222-8333-444455556666/*']);
    expect(piece('app:rebuy-personalization-engine')!.blockPatterns).toEqual(['*://cdn.rebuyengine.test/*']);
    expect(piece('scripttag:bundlecraft.test')!.blockPatterns).toEqual(['*cdn.shopify.com/proxy/0123456789abcdef0123456789abcdef/*']);
    // Never block the store or Shopify.
    for (const p of analysis.pieces) for (const pattern of p.blockPatterns) expect(pattern).not.toMatch(/example-store\.com\/\*$|shopify\.com\/\*$/);
  });

  it('reaches a verdict', () => {
    expect(analysis.verdict).toBe('too-heavy');
  });
});

describe('possible leftovers', () => {
  it('reports failing app requests', () => {
    const failing = analysis.leftovers.find(l => l.type === 'failing-requests');
    expect(failing?.pieceIds).toEqual(['scripttag:oldreviews.test']);
    expect(failing?.urls[0]?.statusCode).toBe(404);
  });

  it('reports duplicate libraries with who loads them', () => {
    const jquery = analysis.leftovers.find(l => l.type === 'duplicate-library');
    expect(jquery?.library).toBe('jQuery');
    expect(jquery?.urls).toHaveLength(2);
    expect(jquery?.pieceIds).toEqual(['app:rebuy-personalization-engine', 'theme']);
  });

  it('groups legacy ScriptTags in one entry', () => {
    const tags = analysis.leftovers.filter(l => l.type === 'scripttag');
    expect(tags).toHaveLength(1);
    expect(tags[0]!.pieceIds.sort()).toEqual(['scripttag:bundlecraft.test', 'scripttag:oldreviews.test']);
  });

  it.each([
    ['https://code.jquery.com/jquery-3.4.1.min.js', 'jQuery'],
    ['https://cdn.rebuyengine.com/onsite/js/vendor-jquery.53df180bd66c5f6b1c1f.js', 'jQuery'],
    ['https://ajax.googleapis.com/ajax/libs/jquery/3.6.0/jquery.min.js', 'jQuery'],
    ['https://code.jquery.com/ui/1.13.2/jquery-ui.min.js', 'jQuery UI'],
    ['https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.js', 'Swiper'],
    ['https://cdn.jsdelivr.net/npm/@glidejs/glide@3.6.0/dist/glide.min.js', 'Glide'],
    ['https://cdn.example.test/js/glide-theme.js', undefined],
    ['https://unpkg.com/tippy.js@6/dist/tippy-bundle.umd.min.js', 'Tippy'],
    ['https://cdn.example.test/js/tippy-theme.js', undefined],
    ['https://unpkg.com/@popperjs/core@2/dist/umd/popper.min.js', 'Popper'],
    ['https://cdn.example.test/js/popper-utils.js', undefined],
    ['https://cdn.jsdelivr.net/npm/dayjs@1/dayjs.min.js', 'Day.js'],
    ['https://cdn.jsdelivr.net/npm/dayjs@1/plugin/utc.js', undefined],
    ['https://cdn.jsdelivr.net/npm/luxon@3/build/global/luxon.min.js', 'Luxon'],
    ['https://cdn.example.test/js/luxon-locale.js', undefined],
    ['https://cdn.jsdelivr.net/npm/photoswipe@5/dist/photoswipe.esm.min.js', 'PhotoSwipe'],
    ['https://cdn.example.test/js/photoswipe-ui-default.min.js', undefined],
    ['https://unpkg.com/masonry-layout@4/dist/masonry.pkgd.min.js', 'Masonry'],
    ['https://unpkg.com/imagesloaded@5/imagesloaded.pkgd.min.js', 'imagesLoaded'],
    ['https://unpkg.com/isotope-layout@3/dist/isotope.pkgd.min.js', 'Isotope'],
    ['https://cdn.jsdelivr.net/npm/handlebars@4/dist/handlebars.runtime.min.js', 'Handlebars'],
    ['https://cdn.example.test/js/handlebars-helpers.js', undefined],
    ['https://unpkg.com/aos@2.3.1/dist/aos.js', 'AOS'],
    ['https://cdn.example.test/js/chaos.js', undefined],
    ['https://cdn.jsdelivr.net/npm/micromodal/dist/micromodal.min.js', 'Micromodal'],
    ['https://cdn.jsdelivr.net/npm/select2@4/dist/js/select2.full.min.js', 'Select2'],
    ['https://cdn.jsdelivr.net/npm/sweetalert2@11/dist/sweetalert2.all.min.js', 'SweetAlert2'],
    ['https://cdn.jsdelivr.net/npm/choices.js/public/assets/scripts/choices.min.js', 'Choices'],
    ['https://cdn.example.test/js/size-choices.js', undefined],
    ['https://hammerjs.github.io/dist/hammer.min.js', 'Hammer.js'],
    ['https://unpkg.com/preact@10/dist/preact.umd.js', 'Preact'],
    ['https://cdn.example.test/js/preact-widget.js', undefined],
    ['https://cdn.jsdelivr.net/npm/intl-tel-input@18/build/js/intlTelInput.min.js', 'intl-tel-input'],
    ['https://cdn.jsdelivr.net/npm/intl-tel-input@18/build/js/utils.js', undefined],
    ['https://cdn.example.test/js/jquery.cookie.js', undefined],
    ['https://cdn.example.test/js/theme.js', undefined],
  ])('detects %s as %s', (url, lib) => {
    expect(detectLibrary(url)).toBe(lib);
  });
});

describe('impact estimates', () => {
  const run = (mainThreadMs: number, tbtMs = 1000) => ({mainThreadMs, tbtMs, lcpMs: 3000, transferBytes: 1e6, score: 40});

  it('compares medians', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    const e = estimate([run(10000), run(10400), run(9800)], [run(9000), run(9100), run(8900)], ['*x*']);
    expect(e.mainThreadMs).toBe(1000);
    expect(e.withinNoise).toBe(false);
  });

  it('flags gains smaller than the spread between baseline runs', () => {
    const e = estimate([run(10000), run(11000)], [run(10200), run(10300)], ['*x*']);
    expect(e.withinNoise).toBe(true);
  });

  it('assumes the measured 25% noise with a single run', () => {
    expect(estimate([run(10000)], [run(8000)], []).withinNoise).toBe(true);
    expect(estimate([run(10000)], [run(7400)], []).withinNoise).toBe(false);
  });

  it('tests apps first-class and skips light tags', () => {
    const ids = impactCandidates(analysis.pieces).map(p => p.id);
    expect(ids).toContain('app:rebuy-personalization-engine');
    expect(ids).not.toContain('tag:facebook');
    expect(impactCandidates(analysis.pieces, 2)).toHaveLength(2);
  });
});
