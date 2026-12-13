/**
 * Gambit: find out which apps slow down a Shopify store.
 *
 *   import {runGambit, renderHtml} from '@red-king-software/gambit';
 *   const report = await runGambit('yourstore.com', {lang: 'en'});
 */
export {runGambit, runPages, normalizeStoreUrl, VERSION} from './gambit.js';
export type {GambitOptions, PageEvent, PagesOptions, ProgressEvent} from './gambit.js';
export {findPageLinks, groupByPage, keptParams, pageKind, planPages, withParams} from './pages.js';
export type {PageKind, PlannedPage} from './pages.js';
export {analyze} from './analyze.js';
export {COMPARE_MARGINS, compareReports, pieceMargin, readReport} from './compare.js';
export type {Comparison, CompareWarning, NumberChange, PieceChange, PieceSide, ReportSide} from './compare.js';
export type {RunInput, Analysis} from './analyze.js';
export {createClassifier} from './attribute/classify.js';
export {parsePage} from './attribute/html.js';
export {THRESHOLDS, allocatePercents, gradePiece, splitTime, verdict} from './grade.js';
export type {TimeSplit} from './grade.js';
export {renderHtml} from './report/html.js';
export {renderAppCheck, renderBudget, renderTerminal, renderThemeStore} from './report/terminal.js';
export {APP_MAX_DROP, APP_PAGE_KINDS, APP_PAGE_WEIGHTS, appExitCode, checkApp, findApp} from './app-check.js';
export {FAIL_ON_GRADES, budgetExitCode, checkBudget, parseBudget, parseFailOn} from './budget.js';
export {THEME_STORE_KINDS, THEME_STORE_RUNS, THEME_STORE_SCORE, checkThemeStore, median, pageScore, themeStoreExitCode} from './theme-store.js';
export {renderCompareTerminal} from './report/compare-terminal.js';
export {writePdf} from './report/pdf.js';
export type {PdfOptions} from './report/pdf.js';
export {SAVE_FORMATS, parseSaveOption, reportBaseName, saveReports} from './save.js';
export type {SaveFormat, SaveOptions} from './save.js';
export type * from './types.js';
