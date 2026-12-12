/**
 * The Theme Store's speed requirement, estimated with `--theme-store`: Shopify asks a theme for an
 * average Lighthouse performance score of at least 60 across the home page, a product and a
 * collection, on mobile and on desktop, and recommends the median of at least three runs per page.
 * https://shopify.dev/docs/storefronts/themes/store/requirements
 *
 * This is a lab estimate, not Shopify's review: the score counts everything on the page, apps too.
 */
import type {Strings} from './i18n.js';
import {pageKind} from './pages.js';
import type {FormFactor, Report, ThemeStoreCheck, ThemeStoreDevice, ThemeStoreKind, ThemeStorePage} from './types.js';

export const THEME_STORE_SCORE = 60;
/** Runs per page Shopify recommends. */
export const THEME_STORE_RUNS = 3;
export const THEME_STORE_KINDS: readonly ThemeStoreKind[] = ['home', 'collection', 'product'];

/** The median of the numbers given, or null when there is none. */
export function median(values: (number | null | undefined)[]): number | null {
  const numbers = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!numbers.length) return null;
  const middle = Math.floor(numbers.length / 2);
  return numbers.length % 2 ? numbers[middle]! : (numbers[middle - 1]! + numbers[middle]!) / 2;
}

/** The score of a page: the median of its runs, or the score of its only run. */
export function pageScore(report: Pick<Report, 'scores' | 'metrics'>): number | null {
  return report.scores?.length ? median(report.scores) : report.metrics.performanceScore;
}

/** `preview_theme_id` in an address, if any. */
export function previewThemeId(url: string): string | undefined {
  try {
    return new URL(url).searchParams.get('preview_theme_id') ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * The check for the reports of one run. Each device takes the first page measured of each kind;
 * `address` is the address given, where `preview_theme_id` is read (the first report's by default).
 */
export function checkThemeStore(reports: Report[], address = reports[0]?.url ?? ''): ThemeStoreCheck {
  const devices: ThemeStoreDevice[] = (['mobile', 'desktop'] as FormFactor[])
    .filter(f => reports.some(r => (r.formFactor ?? 'mobile') === f))
    .map(formFactor => {
      const pages: ThemeStorePage[] = [];
      const missing: ThemeStoreKind[] = [];
      for (const kind of THEME_STORE_KINDS) {
        const report = reports.find(r => (r.formFactor ?? 'mobile') === formFactor && pageKind(r.url) === kind);
        if (!report) {
          missing.push(kind);
          continue;
        }
        const theme = report.facts.theme;
        pages.push({
          kind,
          url: report.url,
          score: pageScore(report),
          runs: report.scores?.length || 1,
          ...(theme && (theme.name !== undefined || theme.id !== undefined) ? {theme: {name: theme.name, id: theme.id}} : {}),
        });
      }
      const scores = pages.map(p => p.score);
      const average = missing.length || scores.some(s => s === null) ? null : Math.round(((scores as number[]).reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
      return {formFactor, pages, missing, average, passed: average === null ? null : average >= THEME_STORE_SCORE};
    });
  const passed = devices.some(d => d.passed === false) ? false : devices.length === 2 && devices.every(d => d.passed) ? true : null;
  const preview = previewThemeId(address);
  return {minScore: THEME_STORE_SCORE, devices, passed, ...(preview ? {previewThemeId: preview} : {})};
}

/** Pages whose theme is not the one `preview_theme_id` asked for: the preview did not apply. */
export function otherThemePages(check: ThemeStoreCheck): ThemeStorePage[] {
  if (!check.previewThemeId) return [];
  const seen = new Set<string>();
  return check.devices
    .flatMap(d => d.pages)
    .filter(p => p.theme?.id !== undefined && String(p.theme.id) !== check.previewThemeId)
    .filter(p => !seen.has(p.url) && Boolean(seen.add(p.url)));
}

/** Exit code of the check: 3 under the score, 1 when a page of a device measured is missing. */
export function themeStoreExitCode(check: ThemeStoreCheck): 0 | 1 | 3 {
  if (check.passed === false) return 3;
  return check.devices.some(d => d.missing.length || d.average === null) ? 1 : 0;
}

/** A theme as the check names it: "Dawn (id 123)". */
export function themeName(theme: ThemeStorePage['theme']): string | undefined {
  if (!theme) return undefined;
  const id = theme.id !== undefined ? `id ${theme.id}` : '';
  return theme.name ? (id ? `${theme.name} (${id})` : theme.name) : id || undefined;
}

/**
 * Notes under the Theme Store check: devices or pages missing, the runs behind each score, the
 * theme measured (and whether the preview applied), and that it is a lab estimate.
 */
export function themeStoreNotes(check: ThemeStoreCheck, t: Strings): {warnings: string[]; notes: string[]} {
  const warnings: string[] = [];
  const titles = (kinds: ThemeStorePage['kind'][]) => t.themeStore.list(kinds.map(k => t.pageKinds[k]));
  for (const d of check.devices) {
    const absent = THEME_STORE_KINDS.filter(k => d.missing.includes(k) || d.pages.some(p => p.kind === k && p.score === null));
    if (absent.length) warnings.push(t.themeStore.missing(t.profileTitle[d.formFactor], titles(absent)));
  }
  for (const f of ['mobile', 'desktop'] as const) if (!check.devices.some(d => d.formFactor === f)) warnings.push(t.themeStore.notMeasured(t.profile[f]));
  const pages = check.devices.flatMap(d => d.pages);
  for (const p of otherThemePages(check)) warnings.push(t.themeStore.otherTheme(t.pageKinds[p.kind], themeName(p.theme)!, check.previewThemeId!));
  const notes: string[] = [];
  if (pages.length) notes.push(t.themeStore.runs(Math.min(...pages.map(p => p.runs))));
  const theme = themeName(pages.find(p => p.theme)?.theme);
  if (theme && !otherThemePages(check).length) notes.push(t.themeStore.theme(theme));
  notes.push(t.themeStore.lab);
  return {warnings, notes};
}
