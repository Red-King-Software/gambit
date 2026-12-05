import {describe, expect, it} from 'vitest';
import {extractUrls, parseAppBlocks, parsePage, parsePixels, parseScriptTags, parseTheme, sliceBalanced, unescapeJsonText} from '../src/attribute/html.js';
import {HTML, PAGE} from './fixtures/store.js';

describe('parsePage', () => {
  const facts = parsePage(HTML, PAGE);

  it('recognises a Liquid storefront', () => {
    expect(facts.isShopify).toBe(true);
    expect(facts.headless).toBe(false);
    expect(facts.shop).toBe('example-store.myshopify.com');
    expect(facts.theme).toMatchObject({name: 'Production', schemaName: 'Dawn', schemaVersion: '15.3.0'});
  });

  it('finds every app block and app embed', () => {
    expect(facts.appBlocks.map(b => b.handle)).toEqual([
      'klaviyo-email-marketing-sms',
      'judge-me-reviews',
      'rebuy-personalization-engine',
      'postscript-sms-marketing',
      'consentmo-gdpr',
    ]);
    expect(facts.appBlocks[0]!.block).toBe('klaviyo-onsite-embed');
  });

  it('collects URLs and extension ids inside each block', () => {
    const klaviyo = facts.appBlocks.find(b => b.handle === 'klaviyo-email-marketing-sms')!;
    expect(klaviyo.urls).toContain('https://static.klaviyo.com/onsite/js/AbCdEf/klaviyo.js?company_id=AbCdEf');
    // JSON-escaped URLs inside inline scripts count too.
    expect(klaviyo.urls).toContain('https://a.klaviyo.com/');
    const judge = facts.appBlocks.find(b => b.handle === 'judge-me-reviews')!;
    expect(judge.extensionIds).toEqual(['019a0000-1111-7222-8333-444455556666']);
  });

  it('does not mistake regular expressions for URLs', () => {
    const consent = facts.appBlocks.find(b => b.handle === 'consentmo-gdpr')!;
    expect(consent.urls.some(u => u.includes('i.test'))).toBe(false);
    expect(consent.urls).toContain('https://app.consentmo.test/');
  });

  it('records where each block sits in the HTML', () => {
    const judge = facts.appBlocks.find(b => b.handle === 'judge-me-reviews')!;
    const inside = HTML.slice(judge.range[0], judge.range[1]);
    expect(inside).toContain('jdgm.settings');
    expect(inside).not.toContain('klaviyo.js');
  });

  it('reads the ScriptTag loader, unescaping and resolving protocol-relative URLs', () => {
    expect(facts.scriptTags).toEqual([
      'https://widgets.oldreviews.test/loader.js?shop=example-store.myshopify.com',
      'https://cdn.shopify.com/proxy/0123456789abcdef0123456789abcdef/apps.bundlecraft.test/embed.js?shop=example-store.myshopify.com&sp-cache-control=x',
    ]);
  });

  it('reads the web pixel configuration', () => {
    expect(facts.pixels).toEqual([
      {id: '111', type: 'APP', apiClientId: 4242, runtimeContext: 'STRICT'},
      {id: '222', type: 'CUSTOM', apiClientId: undefined, runtimeContext: 'LAX'},
      {id: 'shopify-app-pixel', type: 'APP', apiClientId: undefined, runtimeContext: 'STRICT'},
    ]);
  });
});

describe('edge cases', () => {
  it('handles nested and unclosed blocks', () => {
    const html =
      '<!-- BEGIN app block: shopify://apps/outer/blocks/a/1 --><!-- BEGIN app block: shopify://apps/inner/blocks/b/2 --><script src="https://inner.test/x.js"></script><!-- END app block --><!-- END app block --><!-- BEGIN app block: shopify://apps/cut/blocks/c/3 --><script src="https://cut.test/y.js">';
    const blocks = parseAppBlocks(html, 'https://s.test/');
    expect(blocks.map(b => b.handle)).toEqual(['inner', 'outer', 'cut']);
    expect(blocks.find(b => b.handle === 'outer')!.urls).toContain('https://inner.test/x.js');
    expect(blocks.find(b => b.handle === 'cut')!.urls).toContain('https://cut.test/y.js');
  });

  it('tolerates pages without loader, pixels or theme', () => {
    expect(parseScriptTags('<html></html>', 'https://s.test/')).toEqual([]);
    expect(parsePixels('<html></html>')).toEqual([]);
    expect(parseTheme('<html></html>')).toBeUndefined();
  });

  it('flags Hydrogen storefronts as headless', () => {
    const facts = parsePage('<script src="https://cdn.shopify.com/oxygen-v2/1/2/3/4/assets/root.js"></script>', 'https://h.test/');
    expect(facts.isShopify).toBe(true);
    expect(facts.headless).toBe(true);
  });

  it('flags non-Shopify pages', () => {
    expect(parsePage('<html><script src="/app.js"></script></html>', 'https://x.test/').isShopify).toBe(false);
  });

  it('balances brackets and ignores the ones inside strings', () => {
    const text = 'x = [{"a":"]}"},{"b":[1,2]}]; rest';
    expect(sliceBalanced(text, 4)).toBe('[{"a":"]}"},{"b":[1,2]}]');
  });

  it('extracts relative src and href attributes', () => {
    expect(extractUrls('<script src="/apps/loyalty/embed.js"></script>', 'https://s.test/')).toEqual(['https://s.test/apps/loyalty/embed.js']);
  });

  it('unescapes JSON text once', () => {
    expect(unescapeJsonText('https:\\/\\/a.test\\/x.js?b=1\\u0026c=2&amp;d=3\\U0026e=4')).toBe('https://a.test/x.js?b=1&c=2&d=3&e=4');
    expect(unescapeJsonText('a\\u0026amp;b')).toBe('a&amp;b');
  });

  it('reads block markers with or without spaces and stays fast on padded ones', () => {
    const html = '<!--BEGIN app block: shopify://apps/a/blocks/b/1   --><script src="https://a.test/x.js"></script><!--END app block-->';
    expect(parseAppBlocks(html, 'https://s.test/').map(b => [b.handle, b.urls])).toEqual([['a', ['https://a.test/x.js']]]);
    const notMarkers = '<!-- BEGIN app block: not a block --><!-- BEGIN app block: shopify://apps/c/blocks/d >x<!-- END app block -->';
    expect(parseAppBlocks(notMarkers, 'https://s.test/')).toEqual([]);
    const padded = `<!--END app block: shopify://apps/a/blocks/b${' '.repeat(100_000)}<!--END app block${' '.repeat(100_000)}`;
    const unclosed = '<!--END app block='.repeat(20_000);
    const start = performance.now();
    expect(parseAppBlocks(padded, 'https://s.test/')).toEqual([]);
    expect(parseAppBlocks(unclosed, 'https://s.test/')).toEqual([]);
    expect(performance.now() - start).toBeLessThan(500);
  });
});
