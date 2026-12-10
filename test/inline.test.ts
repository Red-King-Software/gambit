import {describe, expect, it} from 'vitest';
import {firstPart, inlineScripts, scriptAt} from '../src/attribute/inline.js';

describe('inline scripts', () => {
  it('takes the first part of an id', () => {
    expect(firstPart('oke-widget-resize')).toBe('oke');
    expect(firstPart('vwoCode')).toBe('vwo');
    expect(firstPart('ReStock-early-cart-guard')).toBe('re');
    expect(firstPart('consentmo_klaviyo')).toBe('consentmo');
  });

  it('finds the script that holds an offset, and none between scripts', () => {
    const html = '<p>a</p><script id="one">var a = 1;</script><p>b</p><script>var b = 2;</script>';
    const scripts = inlineScripts(html);
    expect(scripts.map(s => html.slice(s.start, s.end))).toEqual(['var a = 1;', 'var b = 2;']);
    expect(scriptAt(scripts, html.indexOf('a = 1'))?.tag).toBe('<script id="one">');
    expect(scriptAt(scripts, html.indexOf('b = 2'))?.tag).toBe('<script>');
    expect(scriptAt(scripts, html.indexOf('<p>b'))).toBeUndefined();
  });
});
