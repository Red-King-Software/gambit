import {describe, expect, it} from 'vitest';
import {budgetExitCode, checkBudget, hasLimits, parseBudget, parseFailOn} from '../src/budget.js';
import {renderBudget, renderTerminal} from '../src/report/terminal.js';
import type {Report} from '../src/types.js';
import {report} from './fixtures/report.js';

// The fixture: Google Tag Manager 1,200 ms and Rebuy 1,100 ms (very heavy), Klaviyo 600 ms (heavy);
// apps and tags take 2,960.5 ms, 379,180 bytes and 58% of the processor time.

describe('--fail-on', () => {
  it.each([
    ['heavy', 'heavy'],
    ['Very-Heavy', 'very-heavy'],
    [' a-bit-heavy ', 'a-bit-heavy'],
    ['light', undefined],
    ['too-heavy', undefined],
    ['', undefined],
  ])('%j → %s', (value, grade) => {
    expect(parseFailOn(value)).toBe(grade);
  });
});

describe('--budget', () => {
  it('reads time, data and share with their units', () => {
    expect(parseBudget(['time=500ms,data=500kb,share=25%'])).toEqual({timeMs: 500, dataBytes: 500 * 1024, sharePercent: 25});
    expect(parseBudget(['time=1.5s', 'data=1mb', 'share=30'])).toEqual({timeMs: 1500, dataBytes: 1024 * 1024, sharePercent: 30});
    expect(parseBudget(['TIME=800', 'data=200'])).toEqual({timeMs: 800, dataBytes: 200 * 1024});
    expect(parseBudget([' time = 2S , '])).toEqual({timeMs: 2000});
  });

  it.each([['apps=500ms'], ['time=fast'], ['time=500kb'], ['data=5s'], ['share=120%'], ['time=1s,time=2s'], ['time'], ['time=1=2'], ['']])('rejects %j', value => {
    expect(() => parseBudget([value])).toThrow();
  });

  it('names the part it could not read', () => {
    expect(() => parseBudget(['time=500ms,dta=1mb'])).toThrow('dta=1mb');
  });
});

describe('checking a report', () => {
  it('lists each app or tag at the grade or worse, worst and longest first', () => {
    const b = checkBudget(report('en'), {failOn: 'heavy'});
    expect(b.passed).toBe(false);
    expect(b.failures.map(f => (f.type === 'grade' ? [f.pieceId, f.grade] : f.type))).toEqual([
      ['tag:google tag manager', 'very-heavy'],
      ['app:rebuy-personalization-engine', 'very-heavy'],
      ['app:klaviyo-email-marketing-sms', 'heavy'],
    ]);
    expect(b.failures[0]).toMatchObject({limit: 'heavy', name: 'Google Tag Manager', mainThreadMs: 1200, transferBytes: 122880});
    expect(checkBudget(report('en'), {failOn: 'very-heavy'}).failures).toHaveLength(2);
  });

  it('checks the totals of all apps and tags, with the one that adds the most', () => {
    const b = checkBudget(report('en'), {timeMs: 1000, dataBytes: 300 * 1024, sharePercent: 50});
    expect(b.failures).toEqual([
      {type: 'time', value: 2960.5, limit: 1000, heaviest: {pieceId: 'tag:google tag manager', name: 'Google Tag Manager', value: 1200}},
      {type: 'data', value: 379180, limit: 300 * 1024, heaviest: {pieceId: 'tag:google tag manager', name: 'Google Tag Manager', value: 122880}},
      {type: 'share', value: 58, limit: 50, heaviest: {pieceId: 'tag:google tag manager', name: 'Google Tag Manager', value: 1200}},
    ]);
  });

  it('passes when nothing goes over, and a limit is a maximum', () => {
    const b = checkBudget(report('en'), {timeMs: 2960.5, dataBytes: 379180, sharePercent: 58});
    expect(b).toEqual({limits: {timeMs: 2960.5, dataBytes: 379180, sharePercent: 58}, passed: true, failures: []});
  });

  it('gives the exit code for the run', () => {
    const over = {...report('en'), budget: checkBudget(report('en'), {failOn: 'heavy'})};
    const within = {...report('en'), budget: checkBudget(report('en'), {timeMs: 10_000})};
    expect(budgetExitCode([within, over])).toBe(3);
    expect(budgetExitCode([within])).toBe(0);
    expect(budgetExitCode([report('en')])).toBe(0);
    expect(hasLimits({})).toBe(false);
    expect(hasLimits({sharePercent: 0})).toBe(true);
  });
});

describe('the budget in the terminal', () => {
  const checked = (lang: 'en' | 'es', limits: Parameters<typeof checkBudget>[1], change?: (r: Report) => void): Report => {
    const r = report(lang);
    change?.(r);
    r.budget = checkBudget(r, limits);
    return r;
  };

  it('ends the summary with the limits and what went over them', () => {
    const out = renderTerminal(checked('en', {failOn: 'heavy', timeMs: 1000}), {color: false});
    expect(out).toMatch(/Budget ━+ heavy or worse · time ≤ 1\ss ━━/);
    expect(out).toMatch(/✗ Google Tag Manager is very heavy: 1\.2\ss of processor time and 120\sKB\./);
    expect(out).toMatch(/✗ Klaviyo Email Marketing SMS is heavy: 600\sms/);
    expect(out).toMatch(/✗ Apps and tags take 3\.0\ss of processor time, over the 1\ss budget\. The\s+heaviest is Google Tag Manager, with 1\.2\ss\./);
    expect(out).not.toContain('Within budget');
  });

  it('says when everything is within, in Spanish too', () => {
    const out = renderTerminal(checked('es', {dataBytes: 1024 * 1024, sharePercent: 60}), {color: false});
    expect(out).toMatch(/Límites ━+ datos ≤ 1\sMB · parte ≤ 60\s%/);
    expect(out).toContain('✓ Dentro de los límites.');
    const over = renderBudget(checked('es', {sharePercent: 50}), {color: false});
    expect(over).toMatch(/✗ Las apps y etiquetas se llevan el 58\s% del tiempo de procesador, por encima\s+del\s+límite del 50\s%\.\s+La que más pesa es Google Tag Manager, con 1,2\ss\./);
  });

  it('says on which device each problem is, and has no section without limits', () => {
    const desktop = checked('en', {failOn: 'very-heavy'}, r => {
      r.formFactor = 'desktop';
      r.pieces = r.pieces.map(p => (p.id === 'app:rebuy-personalization-engine' ? {...p, grade: 'light', mainThreadMs: 100} : p));
    });
    const out = renderBudget([checked('en', {failOn: 'very-heavy'}), desktop], {color: false});
    expect(out.split('\n').filter(l => l.includes('✗'))).toEqual([
      expect.stringContaining('✗ Mobile: Google Tag Manager is very heavy'),
      expect.stringContaining('✗ Mobile: Rebuy Personalization Engine is very heavy'),
      expect.stringContaining('✗ Desktop: Google Tag Manager is very heavy'),
    ]);
    expect(renderTerminal(report('en'), {color: false})).not.toContain('Budget');
    expect(renderBudget(report('en'), {color: false})).toBe('');
  });

  it('names the page with several pages', () => {
    const product = checked('en', {sharePercent: 50}, r => {
      r.url = r.finalUrl = 'https://www.example-store.com/products/mug';
    });
    const out = renderTerminal([checked('en', {sharePercent: 50}), product], {color: false});
    expect(out).toMatch(/✗ Home, mobile: Apps and tags take 58% of the processor time, over the 50%/);
    expect(out).toMatch(/✗ Product, mobile: Apps and tags take 58%/);
  });
});
