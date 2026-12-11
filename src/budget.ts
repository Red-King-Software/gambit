/**
 * Budgets for CI: `--fail-on` (no app or tag this heavy) and `--budget` (limits for all apps and
 * tags together). A run that goes over one ends with exit code 3. README.md, "Budgets in CI",
 * explains them.
 */
import {isPiece, splitTime} from './grade.js';
import type {Budget, BudgetFailure, BudgetHeaviest, BudgetLimits, Grade, Piece, Report} from './types.js';

/** Grades `--fail-on` takes: the grade itself or worse breaks the budget. */
export const FAIL_ON_GRADES: readonly Grade[] = ['a-bit-heavy', 'heavy', 'very-heavy'];

const ORDER: Grade[] = ['light', 'a-bit-heavy', 'heavy', 'very-heavy'];

/** The grade of `--fail-on`, or undefined if it is not one. */
export function parseFailOn(value: string): Grade | undefined {
  const grade = value.trim().toLowerCase() as Grade;
  return FAIL_ON_GRADES.includes(grade) ? grade : undefined;
}

const NUMBER = '(\\d+(?:\\.\\d+)?)';
const UNITS = {
  time: {pattern: new RegExp(`^${NUMBER}(ms|s)?$`, 'i'), scale: (unit?: string) => (unit?.toLowerCase() === 's' ? 1000 : 1)},
  data: {pattern: new RegExp(`^${NUMBER}(kb|mb)?$`, 'i'), scale: (unit?: string) => (unit?.toLowerCase() === 'mb' ? 1024 * 1024 : 1024)},
  share: {pattern: new RegExp(`^${NUMBER}(%)?$`), scale: () => 1},
} as const;
const FIELD = {time: 'timeMs', data: 'dataBytes', share: 'sharePercent'} as const;

/**
 * The limits in `--budget` values such as `time=500ms,data=500kb,share=25%`. Each value may hold
 * several limits, and the option may be given more than once. Time is in ms (or `s`), data in KB
 * (or `mb`), share in percent. Throws if a part is not one of those or a limit is given twice.
 */
export function parseBudget(values: string[]): Omit<BudgetLimits, 'failOn'> {
  const limits: Omit<BudgetLimits, 'failOn'> = {};
  for (const part of values.flatMap(v => v.split(',')).map(s => s.trim()).filter(Boolean)) {
    const [key = '', value = '', ...rest] = part.split('=').map(s => s.trim());
    const unit = UNITS[key.toLowerCase() as keyof typeof UNITS];
    const m = unit && !rest.length ? unit.pattern.exec(value) : null;
    if (!m) throw new Error(part);
    const field = FIELD[key.toLowerCase() as keyof typeof FIELD];
    if (limits[field] !== undefined) throw new Error(part);
    const amount = Number(m[1]) * unit.scale(m[2]);
    if (field === 'sharePercent' && amount > 100) throw new Error(part);
    limits[field] = amount;
  }
  if (!Object.keys(limits).length) throw new Error(values.join(','));
  return limits;
}

/** Whether any limit is set. */
export function hasLimits(limits: BudgetLimits): boolean {
  return Object.values(limits).some(v => v !== undefined);
}

/** The app or tag that adds the most to a total, if any adds something. */
function heaviest(pieces: Piece[], value: (p: Piece) => number): {heaviest?: BudgetHeaviest} {
  const top = [...pieces].sort((a, b) => value(b) - value(a))[0];
  return top && value(top) > 0 ? {heaviest: {pieceId: top.id, name: top.name, value: value(top)}} : {};
}

/**
 * Checks one report against the limits. Each app or tag at the `failOn` grade or worse breaks it,
 * heaviest first; then each total over its limit, with the app or tag that adds the most to it.
 */
export function checkBudget(report: Pick<Report, 'pieces' | 'totals'>, limits: BudgetLimits): Budget {
  const pieces = report.pieces.filter(isPiece);
  const failures: BudgetFailure[] = [];
  if (limits.failOn) {
    const from = ORDER.indexOf(limits.failOn);
    const over = pieces.filter(p => p.grade && ORDER.indexOf(p.grade) >= from);
    over.sort((a, b) => ORDER.indexOf(b.grade!) - ORDER.indexOf(a.grade!) || b.mainThreadMs - a.mainThreadMs);
    for (const p of over) failures.push({type: 'grade', limit: limits.failOn, pieceId: p.id, name: p.name, grade: p.grade!, mainThreadMs: p.mainThreadMs, transferBytes: p.transferBytes});
  }
  const time = splitTime(report.pieces).appsMs;
  if (limits.timeMs !== undefined && time > limits.timeMs) failures.push({type: 'time', value: time, limit: limits.timeMs, ...heaviest(pieces, p => p.mainThreadMs)});
  const data = pieces.reduce((a, p) => a + p.transferBytes, 0);
  if (limits.dataBytes !== undefined && data > limits.dataBytes) failures.push({type: 'data', value: data, limit: limits.dataBytes, ...heaviest(pieces, p => p.transferBytes)});
  const share = report.totals.appsPercent;
  if (limits.sharePercent !== undefined && share > limits.sharePercent) failures.push({type: 'share', value: share, limit: limits.sharePercent, ...heaviest(pieces, p => p.mainThreadMs)});
  return {limits, passed: !failures.length, failures};
}

/** Exit code for a run with budgets: 3 if a report went over, 0 if not. */
export function budgetExitCode(reports: Pick<Report, 'budget'>[]): 0 | 3 {
  return reports.some(r => r.budget && !r.budget.passed) ? 3 : 0;
}
