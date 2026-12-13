/**
 * Shared types for Gambit.
 */

/** The Lighthouse profile: a simulated mid-range phone (default) or a desktop computer. */
export type FormFactor = 'mobile' | 'desktop';

/** What kind of thing a request or a slice of main-thread time belongs to. */
export type Kind =
  /** A Shopify app: app block, theme app extension, web pixel, ScriptTag or app proxy. */
  | 'app'
  /** A third-party tag that Gambit could not link to an installed app (analytics, ads, chat...). */
  | 'tag'
  /** The store theme (or, on a headless store, its own storefront code). */
  | 'theme'
  /** The HTML document itself: parsing, styles, layout and inline scripts. */
  | 'page'
  /** Images and files uploaded to the store. */
  | 'content'
  /** Shopify platform code (checkout, analytics, web pixels manager...). */
  | 'shopify'
  /** Browser work that Chrome does not attribute to any URL. */
  | 'browser';

/** How Gambit knows where a request comes from. */
export type Evidence =
  | 'app-block'
  | 'extension'
  | 'scripttag'
  | 'web-pixel'
  | 'app-proxy'
  | 'third-party-web'
  | 'initiator'
  | 'name-match'
  | 'host'
  | 'theme-path'
  | 'shopify'
  | 'document'
  /** A video player (YouTube, Vimeo...) placed by the page's HTML or the theme, not by an app. */
  | 'video-player'
  /** An inline script outside app blocks whose id, globals or URLs name one app or tag of the page. */
  | 'pasted-code'
  /** An app pixel named after the app or tag whose requests carry an account ID from its settings. */
  | 'config-id';

/** One network request, as Gambit needs it. */
export interface NetRecord {
  url: string;
  resourceType: string;
  statusCode: number;
  failed: boolean;
  /** Bytes over the network (compressed, with headers). */
  transferSize: number;
  /** URL of the request that triggered this one, if Chrome knows it. */
  initiatorUrl?: string;
  frameId?: string;
  /** 'page' | 'iframe' | 'worker' */
  target?: string;
}

/** What the store HTML tells us about apps and the theme. */
export interface PageFacts {
  isShopify: boolean;
  /** A Shopify store whose HTML has no Liquid theme (Hydrogen or another headless front end). */
  headless: boolean;
  /** Theme name from `Shopify.theme`, if any. */
  theme?: {name?: string; schemaName?: string; schemaVersion?: string; id?: number | string};
  /** `x.myshopify.com` */
  shop?: string;
  /** App blocks and app embeds found in the HTML. */
  appBlocks: AppBlock[];
  /** Script URLs loaded by the legacy ScriptTag loader (`asyncLoad`). */
  scriptTags: string[];
  /** Web pixels configured on the store. */
  pixels: PixelConfig[];
}

export interface AppBlock {
  /** App handle from `shopify://apps/<handle>/blocks/...` */
  handle: string;
  /** Block or embed name. */
  block: string;
  /** Absolute URLs referenced inside the block. */
  urls: string[];
  /** Versioned theme app extension ids found in `cdn.shopify.com/extensions/<id>/`. */
  extensionIds: string[];
  /** Character offsets of the block inside the HTML. */
  range: [number, number];
}

export interface PixelConfig {
  id: string;
  /** 'APP' | 'CUSTOM' | other */
  type: string;
  apiClientId?: number;
  /** 'STRICT' (web worker) | 'LAX' (iframe) */
  runtimeContext?: string;
}

/** Where one URL belongs. */
export interface Attribution {
  /** Stable id of the owner, e.g. `app:judge-me-reviews`, `tag:Google Tag Manager`, `theme`. */
  id: string;
  kind: Kind;
  name: string;
  evidence: Evidence;
  /** For apps: how the user can block it in an impact run. */
  blockPattern?: string;
}

/** Everything measured for one owner (an app, a tag, the theme...). */
export interface Piece {
  id: string;
  kind: Kind;
  name: string;
  evidence: Evidence[];
  mainThreadMs: number;
  transferBytes: number;
  requests: number;
  failedRequests: number;
  grade?: Grade;
  /** Why this grade (which threshold was crossed). */
  gradeReason?: 'main-thread' | 'transfer';
  blockPatterns: string[];
  urls: PieceUrl[];
  impact?: ImpactResult;
}

export interface PieceUrl {
  url: string;
  resourceType: string;
  statusCode: number;
  transferBytes: number;
  mainThreadMs: number;
  evidence: Evidence;
}

/** Weight of an app or tag. Stable codes for the JSON, the same in every language. */
export type Grade = 'light' | 'a-bit-heavy' | 'heavy' | 'very-heavy';

/** Whether apps and tags are light, heavy or too heavy for the page. Stable codes for the JSON. */
export type Verdict = 'light' | 'heavy' | 'too-heavy';

export interface Totals {
  mainThreadMs: number;
  transferBytes: number;
  requests: number;
  /** Whole percent of the processor time taken by all apps and tags together (the verdict uses it). */
  appsPercent: number;
}

export interface Metrics {
  performanceScore: number | null;
  fcp: number | null;
  lcp: number | null;
  tbt: number | null;
  cls: number | null;
  speedIndex: number | null;
}

export interface Leftover {
  type: 'failing-requests' | 'duplicate-library' | 'scripttag';
  pieceIds: string[];
  /** Library name for duplicate-library. */
  library?: string;
  urls: {url: string; statusCode?: number; pieceId?: string}[];
}

export interface ImpactResult {
  runs: number;
  /** Estimated savings (baseline minus blocked). Positive is good. */
  mainThreadMs: number;
  tbtMs: number | null;
  lcpMs: number | null;
  transferBytes: number;
  scorePoints: number | null;
  /** True if the estimate is smaller than the spread seen between baseline runs. */
  withinNoise: boolean;
  patterns: string[];
}

/** What a file of the theme and media section is. */
export type MediaType = 'image' | 'video' | 'font';

/** One theme file, image, video or font, with its weight. */
export interface MediaFile {
  url: string;
  /** Owner id and kind of the piece the file belongs to, e.g. `theme`, `content`, `shopify`. */
  ownerId: string;
  ownerKind: Kind;
  resourceType: string;
  transferBytes: number;
  mainThreadMs: number;
  grade: Grade;
  /** Why this grade (which threshold was crossed). */
  gradeReason?: 'main-thread' | 'transfer';
  /** A file of a video player (YouTube, Vimeo...) placed by the page's HTML or the theme. */
  videoPlayer?: true;
}

/** All the files of one kind: the theme's code, or the images, videos or fonts of the page. */
export interface MediaGroup {
  count: number;
  transferBytes: number;
  mainThreadMs: number;
  /** Heaviest first. */
  files: MediaFile[];
}

/** The element Chrome painted as the Largest Contentful Paint. */
export interface LcpElement {
  /**
   * What Chrome painted: an image (a picture, a poster, a background), a video (Chrome reports its
   * first frame as an image; Gambit tells them apart by the file) or a block of text.
   */
  type: 'image' | 'video' | 'text';
  /** Short description from Lighthouse: the visible text, the alt text or a CSS selector. */
  label?: string;
  /** The image, when Chrome loaded one for the element. */
  url?: string;
  transferBytes?: number;
  ownerId?: string;
  ownerKind?: Kind;
  /** The element is the video of a player that the page's HTML or the theme placed. */
  videoPlayer?: true;
}

/**
 * The parts of the page that are not apps or tags: the theme's own code and the images, videos
 * and fonts the theme, the store and Shopify load. Apps and tags keep their files; this section
 * does not change the verdict.
 */
export interface ThemeAndMedia {
  /** The theme's scripts and stylesheets (the storefront code on a headless store). */
  themeCode: MediaGroup;
  images: MediaGroup;
  videos: MediaGroup;
  fonts: MediaGroup;
  lcp?: LcpElement;
}

export interface Report {
  tool: {name: 'gambit'; version: string; lighthouseVersion: string};
  url: string;
  finalUrl: string;
  fetchTime: string;
  lang: 'en' | 'es';
  formFactor: FormFactor;
  facts: Omit<PageFacts, 'appBlocks'> & {appBlocks: {handle: string; block: string}[]};
  metrics: Metrics;
  totals: Totals;
  verdict: Verdict;
  pieces: Piece[];
  leftovers: Leftover[];
  /** Missing in reports saved by Gambit 0.2 and older. */
  themeAndMedia?: ThemeAndMedia;
  impact?: {runs: number; baseline: BaselineSpread};
  /** Only with `--fail-on` or `--budget` (src/budget.ts). */
  budget?: Budget;
  /**
   * Performance score of each Lighthouse run, in the order measured, when the page was measured
   * more than once (`--runs`). The rest of the report comes from the median run by processor time.
   */
  scores?: (number | null)[];
  /** Only with `--theme-store` (src/theme-store.ts): the same check in every report of the run. */
  themeStore?: ThemeStoreCheck;
  /** Only with `--app`: the app on this page and what blocking it changed (src/app-check.ts). */
  app?: AppOnPage;
  /** Only with `--app` (src/app-check.ts): the same check in every report of the run. */
  builtForShopify?: AppCheck;
  warnings: string[];
}

/** The app given to `--app`, on one page. */
export interface AppOnPage {
  /** The name given to `--app`. */
  query: string;
  /** Apps and tags of the page that match it, blocked together. Empty when it is not on the page. */
  pieces: {id: string; name: string}[];
  /** What blocking them changed. Missing when the app is not on the page. */
  impact?: ImpactResult;
}

export interface AppCheckPage {
  kind: ThemeStoreKind;
  /** The address measured. */
  url: string;
  /** Share of the page in the weighted score: 0.17, 0.4 or 0.43. */
  weight: number;
  /** Names of the apps and tags blocked; empty when the app is not on the page. */
  pieces: string[];
  /** Score as measured, with the app: the median of its runs. */
  withApp: number | null;
  /** Score with the app blocked; the same as `withApp` when the app is not on the page. */
  withoutApp: number | null;
  runs: number;
}

/**
 * The Built for Shopify speed limit, estimated: an app must not lower the store's mobile
 * Lighthouse performance score by more than 10 points, weighted over the home page (17%), a product
 * (40%) and a collection (43%). Gambit blocks the app's files instead of uninstalling it.
 */
export interface AppCheck {
  /** The name given to `--app`. */
  app: string;
  /** Most points the app may take off the weighted score. */
  maxDrop: number;
  /** The first page of each kind measured on mobile: home, product, collection. */
  pages: AppCheckPage[];
  /** Kinds with no page measured on mobile. */
  missing: ThemeStoreKind[];
  /** Whether the app was on any of the pages. */
  found: boolean;
  /** When it was on none: the apps and tags that were and that Gambit can block, heaviest first. */
  others?: string[];
  /** Weighted scores to one decimal; null when a page or a score is missing. */
  withApp: number | null;
  withoutApp: number | null;
  /** `withApp` minus `withoutApp`, to one decimal: negative when the app lowers the score. */
  change: number | null;
  /** False when the app lowers the score by more than `maxDrop`, true when it does not, null without a change. */
  passed: boolean | null;
}

/** The pages the Theme Store averages. */
export type ThemeStoreKind = 'home' | 'collection' | 'product';

export interface ThemeStorePage {
  kind: ThemeStoreKind;
  /** The address measured. */
  url: string;
  /** Median of the scores of its runs, or null when Lighthouse gave none. */
  score: number | null;
  runs: number;
  /** The theme Shopify showed on the page (`Shopify.theme`). */
  theme?: {name?: string; id?: number | string};
}

export interface ThemeStoreDevice {
  formFactor: FormFactor;
  /** The first page of each kind measured on this device: home, collection, product. */
  pages: ThemeStorePage[];
  /** Kinds with no page measured on this device. */
  missing: ThemeStoreKind[];
  /** Average of the three scores, to one decimal; null when a page or its score is missing. */
  average: number | null;
  /** Whether the average reaches `minScore`; null without an average. */
  passed: boolean | null;
}

/**
 * The Theme Store's speed requirement, estimated: an average Lighthouse performance score of at
 * least 60 across the home page, a product and a collection, on mobile and on desktop.
 */
export interface ThemeStoreCheck {
  minScore: number;
  /** Mobile, then desktop: only the devices measured. */
  devices: ThemeStoreDevice[];
  /** False when a device averages under `minScore`; true when both devices reach it; null otherwise. */
  passed: boolean | null;
  /** `preview_theme_id` of the address given, when it has one. */
  previewThemeId?: string;
}

/** Limits for a CI check. Totals are for all apps and tags together. */
export interface BudgetLimits {
  /** No app or tag may have this grade or a worse one. */
  failOn?: Grade;
  timeMs?: number;
  dataBytes?: number;
  /** Whole percent of the processor time (`totals.appsPercent`). */
  sharePercent?: number;
}

/** The app or tag that adds the most to a total over its limit. `value` is in the total's unit. */
export interface BudgetHeaviest {
  pieceId: string;
  name: string;
  value: number;
}

/**
 * What went over a limit. `grade`: an app or tag at the `--fail-on` grade or worse. `time`, `data`
 * and `share`: a total over its limit, in ms, bytes or whole percent.
 */
export type BudgetFailure =
  | {type: 'grade'; limit: Grade; pieceId: string; name: string; grade: Grade; mainThreadMs: number; transferBytes: number}
  | {type: 'time' | 'data' | 'share'; value: number; limit: number; heaviest?: BudgetHeaviest};

export interface Budget {
  limits: BudgetLimits;
  passed: boolean;
  failures: BudgetFailure[];
}

export interface BaselineSpread {
  mainThreadMs: [number, number];
  tbtMs: [number, number] | null;
  lcpMs: [number, number] | null;
  scorePoints: [number, number] | null;
}
