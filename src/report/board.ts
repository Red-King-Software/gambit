/**
 * Shared board model for the HTML and terminal reports: which owner each of the 64 squares
 * shows, in which colour, and the legend.
 */
import {isPiece} from '../grade.js';
import type {Kind, Piece} from '../types.js';

/** Chart series of the Red King palette, then lighter tints for pieces 5 to 8. */
export const PIECE_COLORS = ['#c8102e', '#2b4a75', '#c98a12', '#2f7d5b', '#e07a8b', '#7f9cc4', '#e3b866', '#7db898'];
export const MAX_COLORED_PIECES = PIECE_COLORS.length;

export const KIND_COLORS: Record<Exclude<Kind, 'app' | 'tag'>, string> = {
  theme: '#6f7b8c',
  page: '#9aa3b0',
  shopify: 'raised',
  content: '#bcc3cd',
  browser: 'sunken',
};

export interface LegendEntry {
  /** Piece id, `other-pieces`, or the kind for non-pieces. */
  id: string;
  kind: Kind | 'other-pieces';
  name: string;
  squares: number;
  mainThreadMs: number;
  /** CSS colour, or 'raised' / 'sunken' / 'striped'. */
  color: string;
  piece?: Piece;
  /** For the grouped entry. */
  count?: number;
}

export interface BoardModel {
  squares: LegendEntry[];
  legend: LegendEntry[];
  pieceSquares: number;
  piecesOnBoard: number;
}

export function buildBoard(pieces: Piece[], nameOf: (p: Piece) => string, otherName: (count: number) => string): BoardModel {
  const legend: LegendEntry[] = [];
  const own = pieces.filter(p => isPiece(p) && p.squares > 0).sort((a, b) => b.squares - a.squares || b.mainThreadMs - a.mainThreadMs);
  own.slice(0, MAX_COLORED_PIECES).forEach((p, i) => {
    legend.push({id: p.id, kind: p.kind, name: nameOf(p), squares: p.squares, mainThreadMs: p.mainThreadMs, color: PIECE_COLORS[i]!, piece: p});
  });
  const rest = own.slice(MAX_COLORED_PIECES);
  if (rest.length) {
    legend.push({
      id: 'other-pieces',
      kind: 'other-pieces',
      name: otherName(rest.length),
      squares: rest.reduce((a, p) => a + p.squares, 0),
      mainThreadMs: rest.reduce((a, p) => a + p.mainThreadMs, 0),
      color: 'striped',
      count: rest.length,
    });
  }
  for (const p of pieces) {
    if (isPiece(p) || p.squares <= 0) continue;
    legend.push({id: p.id, kind: p.kind, name: nameOf(p), squares: p.squares, mainThreadMs: p.mainThreadMs, color: KIND_COLORS[p.kind as keyof typeof KIND_COLORS], piece: p});
  }
  const squares: LegendEntry[] = [];
  for (const entry of legend) for (let i = 0; i < entry.squares; i++) squares.push(entry);
  return {
    squares,
    legend,
    pieceSquares: own.reduce((a, p) => a + p.squares, 0),
    piecesOnBoard: own.length,
  };
}
