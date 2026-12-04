import {describe, expect, it} from 'vitest';
import {allocateSquares, gradePiece, THRESHOLDS, verdict} from '../src/grade.js';

describe('allocateSquares', () => {
  it('always hands out exactly 64 squares', () => {
    const items = [333, 333, 334, 1, 0.4, 2000].map(mainThreadMs => ({mainThreadMs}));
    const squares = allocateSquares(items);
    expect(squares.reduce((a, b) => a + b, 0)).toBe(64);
  });

  it('gives the leftover squares to the largest remainders', () => {
    // 1/3 each: 21.33 → 21, 21, 22 for the first one in remainder order.
    expect(allocateSquares([{mainThreadMs: 1}, {mainThreadMs: 1}, {mainThreadMs: 1}]).sort()).toEqual([21, 21, 22]);
  });

  it('returns zeros when there is no main-thread time', () => {
    expect(allocateSquares([{mainThreadMs: 0}, {mainThreadMs: 0}])).toEqual([0, 0]);
  });
});

describe('gradePiece', () => {
  const kb = (n: number) => n * 1024;
  it.each([
    [0, 0, 'good'],
    [THRESHOLDS.mainThreadMs.inaccuracy - 1, 0, 'good'],
    [THRESHOLDS.mainThreadMs.inaccuracy, 0, 'inaccuracy'],
    [THRESHOLDS.mainThreadMs.mistake, 0, 'mistake'],
    [THRESHOLDS.mainThreadMs.blunder, 0, 'blunder'],
    [0, kb(THRESHOLDS.transferKB.inaccuracy), 'inaccuracy'],
    [0, kb(THRESHOLDS.transferKB.blunder), 'blunder'],
  ] as const)('%d ms and %d bytes → %s', (mainThreadMs, transferBytes, grade) => {
    expect(gradePiece({mainThreadMs, transferBytes}).grade).toBe(grade);
  });

  it('reports which threshold decided the grade', () => {
    expect(gradePiece({mainThreadMs: 600, transferBytes: kb(250)})).toEqual({grade: 'mistake', reason: 'main-thread'});
    expect(gradePiece({mainThreadMs: 10, transferBytes: kb(1200)})).toEqual({grade: 'blunder', reason: 'transfer'});
  });
});

describe('verdict', () => {
  const piece = (grade: 'good' | 'inaccuracy' | 'mistake' | 'blunder', squares = 1, kind: 'app' | 'tag' | 'theme' = 'app') => ({kind, grade, squares});

  it('is a good position with light pieces', () => {
    expect(verdict([piece('good', 3), piece('inaccuracy', 4), piece('good', 40, 'theme')])).toBe('good-position');
  });

  it('is check with a mistake or a crowded board', () => {
    expect(verdict([piece('mistake', 2)])).toBe('check');
    expect(verdict([piece('inaccuracy', 8), piece('inaccuracy', 8)])).toBe('check');
  });

  it('is checkmate with a blunder or half the board', () => {
    expect(verdict([piece('blunder', 1)])).toBe('checkmate');
    expect(verdict([piece('inaccuracy', 16), piece('inaccuracy', 16)])).toBe('checkmate');
  });

  it('ignores the theme and the platform', () => {
    expect(verdict([piece('good', 60, 'theme')])).toBe('good-position');
  });
});
