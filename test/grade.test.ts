import {describe, expect, it} from 'vitest';
import {allocatePercents, gradePiece, splitTime, THRESHOLDS, verdict} from '../src/grade.js';
import type {Grade, Kind} from '../src/types.js';

describe('allocatePercents', () => {
  it('always adds up to exactly 100', () => {
    const items = [333, 333, 334, 1, 0.4, 2000].map(mainThreadMs => ({mainThreadMs}));
    const percents = allocatePercents(items);
    expect(percents.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('gives what is left to the largest remainders', () => {
    // 1/3 each: 33.33 → 33, 33 and 34 for the first one in remainder order.
    expect(allocatePercents([{mainThreadMs: 1}, {mainThreadMs: 1}, {mainThreadMs: 1}]).sort()).toEqual([33, 33, 34]);
  });

  it('splits any other total', () => {
    expect(allocatePercents([{mainThreadMs: 1}, {mainThreadMs: 3}], 8)).toEqual([2, 6]);
  });

  it('returns zeros when there is no main-thread time', () => {
    expect(allocatePercents([{mainThreadMs: 0}, {mainThreadMs: 0}])).toEqual([0, 0]);
  });
});

describe('gradePiece', () => {
  const kb = (n: number) => n * 1024;
  it.each([
    [0, 0, 'light'],
    [THRESHOLDS.mainThreadMs.aBitHeavy - 1, 0, 'light'],
    [THRESHOLDS.mainThreadMs.aBitHeavy, 0, 'a-bit-heavy'],
    [THRESHOLDS.mainThreadMs.heavy, 0, 'heavy'],
    [THRESHOLDS.mainThreadMs.veryHeavy, 0, 'very-heavy'],
    [0, kb(THRESHOLDS.transferKB.aBitHeavy), 'a-bit-heavy'],
    [0, kb(THRESHOLDS.transferKB.veryHeavy), 'very-heavy'],
  ] as const)('%d ms and %d bytes → %s', (mainThreadMs, transferBytes, grade) => {
    expect(gradePiece({mainThreadMs, transferBytes}).grade).toBe(grade);
  });

  it('reports which threshold decided the grade', () => {
    expect(gradePiece({mainThreadMs: 600, transferBytes: kb(250)})).toEqual({grade: 'heavy', reason: 'main-thread'});
    expect(gradePiece({mainThreadMs: 10, transferBytes: kb(1200)})).toEqual({grade: 'very-heavy', reason: 'transfer'});
  });
});

const piece = (grade: Grade | undefined, mainThreadMs: number, kind: Kind = 'app') => ({kind, grade, mainThreadMs});

describe('splitTime', () => {
  it('puts all apps and tags together and the rest on their own, adding up to 100', () => {
    const split = splitTime([piece('light', 100), piece('light', 150, 'tag'), piece(undefined, 500, 'theme'), piece(undefined, 250, 'page')]);
    expect(split.appsMs).toBe(250);
    expect(split.appsPercent).toBe(25);
    expect(split.others.map(o => [o.piece.kind, o.percent])).toEqual([
      ['theme', 50],
      ['page', 25],
    ]);
  });

  it('leaves out owners with no processor time', () => {
    expect(splitTime([piece('light', 10), piece(undefined, 0, 'browser')]).others).toEqual([]);
  });
});

describe('verdict', () => {
  it('is light when no app is heavy and apps take under a quarter of the time', () => {
    expect(verdict([piece('light', 30), piece('a-bit-heavy', 160), piece(undefined, 810, 'theme')])).toBe('light');
  });

  it('is heavy with a heavy app or a quarter of the time', () => {
    expect(verdict([piece('heavy', 600), piece(undefined, 5000, 'theme')])).toBe('heavy');
    expect(verdict([piece('a-bit-heavy', 125), piece('a-bit-heavy', 125), piece(undefined, 750, 'theme')])).toBe('heavy');
  });

  it('is too heavy with a very heavy app or half of the time', () => {
    expect(verdict([piece('very-heavy', 1000), piece(undefined, 9000, 'theme')])).toBe('too-heavy');
    expect(verdict([piece('a-bit-heavy', 250), piece('a-bit-heavy', 250), piece(undefined, 500, 'theme')])).toBe('too-heavy');
  });

  it('ignores the theme and the platform', () => {
    expect(verdict([piece(undefined, 6000, 'theme'), piece(undefined, 3000, 'shopify')])).toBe('light');
  });

  it('agrees with the share the reports show', () => {
    // 24.6% rounds to 25%, so the report says 25% and the verdict must be heavy.
    const pieces = [piece('light', 246), piece(undefined, 754, 'theme')];
    expect(splitTime(pieces).appsPercent).toBe(25);
    expect(verdict(pieces)).toBe('heavy');
  });
});
