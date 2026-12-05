/**
 * The Red King crown and the GAMBIT wordmark for the terminal, drawn with half blocks (▀ ▄ █):
 * three lines high. The crown follows the logo: two side pieces and a middle one, apart.
 */

/** Five rows of pixels each: `#` filled. */
const CROWN = ['#....#....#', '##..###..##', '###.###.###', '###.###.###', '###.###.###'];
const LETTERS: Record<string, string[]> = {
  G: ['.####', '#....', '#..##', '#...#', '.###.'],
  A: ['.###.', '#...#', '#####', '#...#', '#...#'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  B: ['####.', '#...#', '####.', '#...#', '####.'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..'],
};

/** Two rows of pixels per line of text. */
function halfBlocks(rows: string[]): string[] {
  const lines: string[] = [];
  for (let y = 0; y < rows.length; y += 2) {
    const top = rows[y]!;
    const bottom = rows[y + 1] ?? '';
    lines.push(
      [...top]
        .map((c, x) => {
          const up = c === '#';
          const down = bottom[x] === '#';
          return up && down ? '█' : up ? '▀' : down ? '▄' : ' ';
        })
        .join(''),
    );
  }
  return lines;
}

const CROWN_LINES = halfBlocks(CROWN);
const WORD_LINES = (() => {
  const letters = [...'GAMBIT'].map(ch => halfBlocks(LETTERS[ch]!));
  return CROWN_LINES.map((_, i) => letters.map(l => l[i]).join(' '));
})();

/** Columns taken by the crown and the word, with the indent. */
export const LOGO_WIDTH = 2 + CROWN_LINES[0]!.length + 2 + WORD_LINES[0]!.length;
const GAP = 3;

const visible = (s: string) => [...s.replace(/\x1b\[[0-9;]*m/g, '')].length;

export interface LogoPaint {
  crown: (s: string) => string;
  word: (s: string) => string;
}

/**
 * The logo with up to three short lines to its right, such as the store and the date. When they
 * do not fit in `width`, they go under the logo instead.
 */
export function logoLines(paint: LogoPaint, side: string[], width: number): string[] {
  const logo = CROWN_LINES.map((crown, i) => `  ${paint.crown(crown)}  ${paint.word(WORD_LINES[i]!)}`);
  const fits = side.every(s => LOGO_WIDTH + GAP + visible(s) <= width);
  if (fits) return logo.map((line, i) => (side[i] ? `${line}${' '.repeat(GAP)}${side[i]}` : line));
  return [...logo, '', ...side.map(s => `  ${s}`)];
}
