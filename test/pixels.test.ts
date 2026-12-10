import {describe, expect, it} from 'vitest';
import {analyze} from '../src/analyze.js';
import {hasWord, isAccountId, pixelAccountIds} from '../src/attribute/pixels.js';
import {strings} from '../src/i18n.js';
import {ownerLabel} from '../src/report/html.js';
import {PAGE, rec} from './fixtures/store.js';

const pixel = (id: string, settings: Record<string, unknown>, type = 'APP') =>
  `{"id":"${id}","configuration":${JSON.stringify(JSON.stringify(settings))},"eventPayloadVersion":"v1","runtimeContext":"STRICT","type":"${type}","apiClientId":${id}}`;
const worker = (id: string) => rec(`https://www.example-store.com/web-pixels@9f42d0f0w/web-pixel-${id}@1/sandbox/worker.modern.js`, {target: 'worker', frameId: undefined});

describe('account IDs in pixel settings', () => {
  it.each([
    ['AbCdEf', true],
    ['n1czuictlc', true],
    ['123456789012345', true],
    ['G-ABC123', true],
    ['default', false],
    ['custom', false],
    ['ABCDEF', false],
    ['12345', false],
    ['1234567', false],
    ['https://example.test/', false],
    ['AbC', false],
  ])('%s → %s', (value, expected) => {
    expect(isAccountId(value)).toBe(expected);
  });

  it('finds an ID only as a whole word', () => {
    expect(hasWord('https://x.test/AbCdEf/a.js', 'AbCdEf')).toBe(true);
    expect(hasWord('https://x.test/a.js?id=AbCdEf', 'AbCdEf')).toBe(true);
    expect(hasWord('https://x.test/xAbCdEf.js', 'AbCdEf')).toBe(false);
    expect(hasWord('https://x.test/AbCdEf1.js?k=AbCdEf', 'AbCdEf')).toBe(true);
    expect(hasWord('https://x.test/G-AB12CD.js', 'G-AB12CD')).toBe(true);
    expect(hasWord('https://x.test/a.js', 'AbCdEf')).toBe(false);
  });

  it('reads them from the settings of app pixels only, nested or not', () => {
    const html = `<script>({webPixelsConfigList: [${pixel('501', {account: {id: 'AbCdEf'}, mode: 'default', n: 123456789})}, ${pixel('502', {pixel_id: '1'})}, ${pixel('503', {gtm: 'GTM-AB12CD'}, 'CUSTOM')}]})</script>`;
    expect(pixelAccountIds(html)).toEqual(new Map([['501', ['AbCdEf', '123456789']]]));
  });
});

describe('app pixels named after their app', () => {
  const html = [
    '<html><head>',
    '<!-- BEGIN app block: shopify://apps/klaviyo-email-marketing-sms/blocks/embed/1 --><script src="https://static.klaviyo.test/onsite/js/AbCdEf/klaviyo.js?company_id=AbCdEf"></script><!-- END app block -->',
    `<script>({webPixelsConfigList: [${[
      pixel('501', {accountID: 'AbCdEf'}),
      pixel('502', {pixel_id: '123456789012345'}),
      pixel('503', {project: 'zz9abc1'}),
      pixel('504', {mode: 'default', shop: 'example-store'}),
      pixel('505', {key: 'Store77'}),
      pixel('506', {key: 'Cdn123'}),
      pixel('507', {key: 'AbCdEfGh'}),
    ].join(',')}]})</script>`,
    '</head><body></body></html>',
  ].join('\n');
  const a = analyze({
    finalUrl: PAGE,
    documentUrl: PAGE,
    html,
    records: [
      ...['501', '502', '503', '504', '505', '506', '507'].map(worker),
      rec('https://static.klaviyo.test/onsite/js/AbCdEf/klaviyo.js?company_id=AbCdEf'),
      rec('https://connect.facebook.net/signals/config/123456789012345?v=2.9'),
      // The same ID with two owners: no name.
      rec('https://www.clarity.ms/tag/zz9abc1'),
      rec('https://cdn.other-vendor.test/zz9abc1.js'),
      // The store's own domain and shared hosting say nothing.
      rec('https://api.example-store.com/x?key=Store77'),
      rec('https://d123.cloudfront.net/Cdn123/app.js'),
      // Only inside a longer word: no match.
      rec('https://cdn.third-vendor.test/xAbCdEfGhx.js'),
    ],
    mainThreadByUrl: new Map(),
    inline: [],
  });
  const piece = (id: string) => a.pieces.find(p => p.id === `pixel:${id}`)!;

  it('names a pixel after the app or tag whose requests carry its account ID', () => {
    expect(piece('501')).toMatchObject({name: 'Pixel · Klaviyo Email Marketing SMS', kind: 'app'});
    expect(piece('501').evidence).toEqual(['web-pixel', 'config-id']);
    expect(piece('502').name).toBe('Pixel · Facebook');
  });

  it('keeps the id when the ID is missing, generic, shared, on the store or on shared hosting', () => {
    for (const id of ['503', '504', '505', '506', '507']) expect(piece(id)).toMatchObject({name: `App pixel ${id}`, evidence: ['web-pixel']});
  });

  it('shows the name in the report language', () => {
    expect(ownerLabel(piece('501'), a, strings('es'))).toBe('Píxel · Klaviyo Email Marketing SMS');
    expect(ownerLabel(piece('503'), a, strings('es'))).toBe('Píxel de app 503');
  });
});
