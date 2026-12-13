/**
 * Every visible string, in English (default) and Spanish.
 *
 * Plain language first: the report is read by store owners, not by performance engineers.
 * Technical names (LCP, TBT, main thread) only appear next to a plain label or in the glossary.
 */
import type {Evidence, FormFactor, Grade, Kind, Leftover, Verdict} from './types.js';

export type Lang = 'en' | 'es';
/** A progress step, as it reads while it runs and once it is done. */
export interface Step {
  running: string;
  done: string;
}

/** How a page-level number compares with Lighthouse's own scoring. */
export type Rating = 'good' | 'average' | 'poor';

/** Numbers the glossary quotes, so the text always matches the code. */
export interface GlossaryNumbers {
  /** Weight thresholds for one app or tag: main-thread ms and transferred KB. */
  ms: {aBitHeavy: number; heavy: number; veryHeavy: number};
  kb: {aBitHeavy: number; heavy: number; veryHeavy: number};
  /** Share of processor time taken by all apps and tags together, in percent. */
  share: {heavy: number; tooHeavy: number};
  /** Lighthouse limits for the page numbers in each profile measured, in ms. */
  pages: {formFactor: FormFactor; lcp: {good: number; poor: number}; tbt: {good: number; poor: number}}[];
}

export interface Strings {
  tagline: string;
  /** `gambit compare before.json after.json` */
  compare: {
    title: string;
    columns: {before: string; after: string; change: string};
    processor: string;
    appsShare: string;
    /** `value` is the number, `text` the same number signed and formatted. */
    points: (value: number, text: string) => string;
    gone: (n: number) => string;
    added: (n: number) => string;
    /** Apps and tags left out of a list; the JSON has them all. */
    more: (n: number) => string;
    changed: string;
    nothingChanged: string;
    withinNoise: string;
    noise: string;
    warnings: Record<'different-page' | 'different-profile' | 'different-lighthouse' | 'before-is-newer', string>;
    saved: (path: string) => string;
    usage: string;
    unreadable: (path: string) => string;
  };
  /** Verdict as a headline and the reason behind it. */
  verdict: Record<Verdict, string>;
  verdictLine: Record<Verdict, string>;
  /** Weight of one app or tag. */
  grade: Record<Grade, string>;
  rating: Record<Rating, string>;
  kind: Record<Kind, string>;
  /** Name for non-app owners (theme, page...). */
  ownerName: (kind: Kind, themeName?: string, headless?: boolean) => string;
  evidence: Record<Evidence, string>;
  /** "13 apps and tags take 45% of the processor time while the page loads." */
  shareSummary: (pieces: number, percent: string) => string;
  shareTitle: string;
  shareIntro: (total: string, formFactor: FormFactor) => string;
  shareApps: string;
  metrics: {score: string; lcp: string; tbt: string; mainThread: string; transfer: string; requests: string; cls: string; fcp: string};
  /** Technical name shown next to the plain one. */
  metricHint: {score: string; lcp: string; tbt: string; transfer: string};
  table: {
    piece: string;
    /** First column of the table for the theme, the page, Shopify... */
    part: string;
    weight: string;
    mainThread: string;
    transfer: string;
    requests: string;
    impact: string;
    how: string;
    showFiles: (n: number) => string;
    hideFiles: string;
    notMeasured: string;
  };
  piecesTitle: string;
  piecesIntro: string;
  otherTitle: string;
  otherIntro: string;
  /** The theme and media section. */
  media: {
    title: string;
    intro: string;
    groups: {themeCode: string; storefrontCode: string; images: string; videos: string; fonts: string};
    /** Weight of one file (in Spanish the words agree with "archivo", not with "app"). */
    grade: Record<Grade, string>;
    /** Table column: how many files. */
    files: string;
    /** "12 files", for screen readers and the terminal. */
    fileCount: (n: number) => string;
    /** Terminal: title of the list of the heaviest files. */
    heaviest: string;
    /** Who loaded a file of a video player that the page's HTML or the theme placed (short: a table column). */
    themePlayer: string;
    /** The Largest Contentful Paint element; `time` is when it appeared, if known. */
    lcpImage: (time: string | null, file: string | null, size: string | null, owner: string | null) => string;
    lcpVideo: (time: string | null, file: string | null, size: string | null, owner: string | null) => string;
    lcpText: (time: string | null, label: string | null) => string;
  };
  noPieces: string;
  moreUrls: (n: number) => string;
  morePieces: (n: number) => string;
  leftoversTitle: string;
  leftoversIntro: string;
  noLeftovers: string;
  leftover: Record<Leftover['type'], {title: (l: Leftover, names: string) => string; body: string}>;
  impactTitle: string;
  impactIntro: (runs: number) => string;
  impactNoise: string;
  impactWithinNoise: string;
  impactNotRun: string;
  impactColumns: {mainThread: string; tbt: string; lcp: string; score: string; transfer: string};
  warnings: Record<string, string>;
  glossaryTitle: string;
  glossary: (n: GlossaryNumbers) => {term: string; text: string}[];
  methodTitle: string;
  method: (formFactors: FormFactor[]) => string[];
  disclaimer: string;
  madeBy: (version: string) => string;
  reportFor: string;
  skipLink: string;
  /** The Lighthouse profile in one word, as in "on mobile". */
  profile: Record<FormFactor, string>;
  /** The profile as a title or tab. */
  profileTitle: Record<FormFactor, string>;
  /** What each profile simulates. */
  profileDetail: Record<FormFactor, string>;
  /** Label for the tabs that switch between profiles. */
  profileTabs: string;
  /** Names of the kinds of page Gambit finds and measures in one run. */
  pageKinds: {home: string; collection: string; product: string};
  /** Several pages in one report: the view of every page and its parts. */
  pages: {
    all: string;
    /** Label for the tabs that switch between pages. */
    tabs: string;
    count: (n: number) => string;
    intro: string;
    numbersTitle: string;
    mapTitle: string;
    mapIntro: string;
    page: string;
    verdict: string;
    notLoaded: string;
    /** Where to start, with the page (and the device) where it weighs most. */
    startWith: (name: string, amount: string, where: string) => string;
  };
  measured: (date: string, lighthouse: string, formFactors: FormFactor[]) => string;
  /** Summary hint: the heaviest app or tag, and why. */
  startWith: (name: string, amount: string) => string;
  /** The CI check of --fail-on and --budget, in the terminal. Amounts come formatted. */
  budget: {
    title: string;
    /** The limits, next to the title: "heavy or worse", "time ≤ 500 ms"... */
    limits: {failOn: (grade: string) => string; time: (limit: string) => string; data: (limit: string) => string; share: (limit: string) => string};
    within: string;
    /** An app or tag at the --fail-on grade or worse; `grade` comes in lower case. */
    grade: (name: string, grade: string, time: string, data: string) => string;
    total: {time: (value: string, limit: string) => string; data: (value: string, limit: string) => string; share: (value: string, limit: string) => string};
    heaviest: (name: string, value: string) => string;
  };
  /** The check of --theme-store, in the terminal and the HTML report. Scores come formatted. */
  themeStore: {
    title: string;
    /** What the check asks, next to the title in the terminal. */
    rule: string;
    /** Section title in the HTML report. */
    heading: string;
    intro: string;
    device: (device: string, average: string, pages: string) => string;
    pageScore: (page: string, score: string) => string;
    missing: (device: string, pages: string) => string;
    /** `device` in lower case. */
    notMeasured: (device: string) => string;
    runs: (runs: number) => string;
    theme: (name: string) => string;
    otherTheme: (page: string, shown: string, wanted: string) => string;
    lab: string;
    columns: {device: string; average: string; result: string};
    result: {passed: string; failed: string; none: string};
    list: (items: string[]) => string;
  };
  /** The check of --app, in the terminal and the HTML report. Scores and points come formatted. */
  appCheck: {
    title: string;
    /** What the check asks, next to the title in the terminal. */
    rule: string;
    /** Section title in the HTML report. */
    heading: string;
    intro: string;
    lowers: (app: string, points: string, without: string, withIt: string) => string;
    doesNotLower: (app: string, without: string, withIt: string) => string;
    pages: (list: string) => string;
    pageScores: (page: string, without: string, withIt: string) => string;
    missing: (pages: string) => string;
    notMobile: string;
    notFound: (app: string, others?: string) => string;
    notOnPage: (pages: string) => string;
    blocked: (names: string) => string;
    runs: (runs: number) => string;
    lab: string;
    columns: {page: string; weight: string; without: string; with: string; change: string};
    weighted: string;
    list: (items: string[]) => string;
  };
  amountTime: (value: string) => string;
  amountBytes: (value: string) => string;
  /** Names Gambit makes up when the page gives none. */
  names: {
    appPixel: (id: string) => string;
    customPixel: (id: string) => string;
    /** An app pixel named after the app or tag it works for. */
    namedPixel: (owner: string) => string;
    appExtension: (id: string) => string;
    appProxy: (path: string) => string;
  };
  // Terminal
  cli: {
    loading: (url: string, formFactors: FormFactor[]) => string;
    loadingPages: (host: string, pages: number, formFactors: FormFactor[]) => string;
    /** Outside a terminal: the page about to be measured. */
    pageLine: (title: string, url: string) => string;
    /** No link to a page of this kind was found. */
    noPage: (title: string) => string;
    pageFailed: (title: string, message: string) => string;
    pagesWithOneUrl: string;
    appNeedsName: string;
    appOnDesktop: string;
    otherStore: (url: string, first: string) => string;
    baseline: (run: number, of: number) => string;
    analysed: string;
    impactPlan: (pieces: number, runs: number, minutes: number) => string;
    /** Before the runs of --app without --impact, on a page where the app is. */
    appPlan: (runs: number, minutes: number) => string;
    appNotOnPage: string;
    impact: (name: string, index: number, of: number, run: number, runs: number) => string;
    /** Live progress in a terminal: each step while it runs and once it is done, and the time left. */
    live: {
      load: Step;
      /** Loading one of several pages. */
      loadPage: Step;
      runOf: (run: number, of: number) => string;
      impact: (name: string, index: number, of: number) => Step;
      pdf: Step;
      left: (time: string) => string;
    };
    saved: (path: string) => string;
    topPieces: string;
    columns: {weight: string; piece: string; time: string; data: string; impact: string};
    nothing: string;
    /** Table title note when both profiles are shown: weights come from one of them. */
    weightOn: (profile: string) => string;
    startWithOn: (name: string, amount: string, profile: string) => string;
    /** "mobile and desktop". */
    profiles: (formFactors: FormFactor[]) => string;
    /** Titles of the terminal summary sections that have no title in the HTML report. */
    sections: {verdict: string; numbers: string};
    /** Sections of the summary with several pages. */
    pagesSections: {verdict: string; map: string; numbers: string};
    verdictNote: string;
    mapNote: string;
    mapLegend: {heavy: string; aBitHeavy: string; light: string; notLoaded: string};
    /** Short column titles for the page numbers when each page is a row (terminal and HTML). */
    numberColumns: {score: string; lcp: string; tbt: string; transfer: string};
    /** Next to each verdict: the share of processor time that goes to apps and tags. */
    appsShare: (percent: string) => string;
    /** Leftovers not listed in the terminal. */
    moreLeftovers: (n: number) => string;
    /** Questions after the results, when Gambit runs in a terminal. */
    saveAsk: string;
    saveInvalid: string;
    folderAsk: (folder: string) => string;
    /** Outside a terminal and without --save. */
    saveHint: string;
    makingPdf: string;
    badSave: (value: string) => string;
    badFailOn: (value: string) => string;
    badBudget: (value: string) => string;
    /** The output folder still has a shell variable in it, such as $env:USERPROFILE. */
    unexpanded: (path: string, typed: string, name: string) => string;
    cannotUse: (path: string, reason: string) => string;
    outReason: {create: string; notFolder: string; noWrite: string};
    help: string;
    failed: (message: string) => string;
  };
}

const en: Strings = {
  tagline: 'Find out which apps slow down your Shopify store.',
  compare: {
    title: 'Before and after',
    columns: {before: 'Before', after: 'After', change: 'Change'},
    processor: 'Processor time',
    appsShare: 'Apps and tags',
    points: (value, text) => `${text} ${Math.abs(value) === 1 ? 'point' : 'points'}`,
    gone: n => `No longer loading (${n})`,
    added: n => `New (${n})`,
    more: n => `and ${n} more in the JSON file`,
    changed: 'Biggest changes',
    nothingChanged: 'No app or tag changed by more than the noise.',
    withinNoise: 'within noise',
    noise: 'Each report is one load, and two loads of the same unchanged page differ too. Changes marked “within noise” are smaller than what we measured between two such loads in 9 of 10 cases. Compare reports made on the same machine and network.',
    warnings: {
      'different-page': 'The two reports are for different pages.',
      'different-profile': 'One report is mobile and the other desktop: compare like with like.',
      'different-lighthouse': 'The reports come from different Lighthouse versions.',
      'before-is-newer': 'The “before” report is newer than the “after” one: check the order.',
    },
    saved: path => `Saved ${path}`,
    usage: 'Usage: gambit compare <before.json> <after.json> [--lang en|es] [--json] [--out <dir>]',
    unreadable: path => `${path} is not a Gambit JSON report`,
  },
  verdict: {light: 'Apps are light', heavy: 'Apps are heavy', 'too-heavy': 'Apps are too heavy'},
  verdictLine: {
    light: 'No app or tag is heavy, and together they take less than a quarter of the processor time.',
    heavy: 'At least one app or tag is heavy, or together they take a quarter of the processor time or more.',
    'too-heavy': 'At least one app or tag is very heavy, or together they take half of the processor time or more.',
  },
  grade: {'very-heavy': 'Very heavy', heavy: 'Heavy', 'a-bit-heavy': 'A bit heavy', light: 'Light'},
  rating: {good: 'Good', average: 'Needs work', poor: 'Poor'},
  kind: {
    app: 'App',
    tag: 'Third-party tag',
    theme: 'Theme',
    page: 'Page',
    content: 'Store content',
    shopify: 'Shopify',
    browser: 'Browser',
  },
  ownerName: (kind, themeName, headless) =>
    ({
      app: 'App',
      tag: 'Tag',
      theme: headless ? 'Storefront code' : themeName ? `Theme · ${themeName}` : 'Theme',
      page: 'Page (HTML, styles, inline scripts)',
      content: 'Store content (images, files)',
      shopify: 'Shopify platform',
      browser: 'Browser (not attributable)',
    })[kind],
  evidence: {
    'app-block': 'app block in the HTML',
    extension: 'theme app extension',
    scripttag: 'ScriptTag (legacy)',
    'web-pixel': 'web pixel',
    'app-proxy': 'app proxy',
    'third-party-web': 'known vendor',
    initiator: 'loaded by its scripts',
    'name-match': 'matched by name',
    host: 'domain',
    'theme-path': 'theme files',
    shopify: 'Shopify',
    document: 'HTML document',
    'video-player': 'video player placed by the theme',
    'pasted-code': 'code pasted in the theme',
    'config-id': 'named by an ID in its settings',
  },
  shareSummary: (pieces, percent) =>
    pieces === 0
      ? 'No app or tag uses processor time while the page loads.'
      : `${pieces} ${pieces === 1 ? 'app or tag takes' : 'apps and tags take'} ${percent} of the processor time while the page loads.`,
  shareTitle: 'Who takes the time?',
  shareIntro: (total, formFactor) =>
    formFactor === 'desktop'
      ? `Processor time on a desktop computer while the page loads: ${total} in all.`
      : `Processor time on a mid-range phone while the page loads: ${total} in all.`,
  shareApps: 'Apps and tags',
  metrics: {
    score: 'Speed score',
    lcp: 'Until the main content shows',
    tbt: 'Time the page cannot respond',
    mainThread: 'Processor time',
    transfer: 'Data downloaded',
    requests: 'Requests',
    cls: 'Layout shift',
    fcp: 'Until something shows',
  },
  metricHint: {score: 'Lighthouse', lcp: 'LCP', tbt: 'TBT', transfer: 'whole page'},
  table: {
    piece: 'App or tag',
    part: 'Part of the page',
    weight: 'Weight',
    mainThread: 'Processor time',
    transfer: 'Data',
    requests: 'Requests',
    impact: 'If you remove it',
    how: 'How Gambit knows',
    showFiles: n => `Show files (${n})`,
    hideFiles: 'Hide files',
    notMeasured: 'not measured',
  },
  piecesTitle: 'Apps and tags',
  piecesIntro: 'Heaviest first. “Show files” lists what each one loads and how Gambit knew it was theirs.',
  otherTitle: 'The rest of the page',
  otherIntro: 'Code that is not an app or a tag: the theme, the page itself, Shopify and work the browser does not tie to any file.',
  media: {
    title: 'Theme and media',
    intro: 'What the page loads apart from apps and tags: the theme’s own code and the images, videos and fonts of the store. Each file has a weight, on the same scale as apps. This section does not change the verdict.',
    groups: {themeCode: 'Theme code', storefrontCode: 'Storefront code', images: 'Images', videos: 'Videos', fonts: 'Fonts'},
    grade: {'very-heavy': 'Very heavy', heavy: 'Heavy', 'a-bit-heavy': 'A bit heavy', light: 'Light'},
    files: 'Files',
    fileCount: n => (n === 1 ? '1 file' : `${n} files`),
    heaviest: 'Heaviest files',
    themePlayer: 'Theme video player',
    lcpImage: (time, file, size, owner) =>
      `The largest element on screen${time ? `, painted at ${time},` : ''} is an image${file ? `: ${file}` : ''}${size || owner ? ` (${[size, owner].filter(Boolean).join(', ')})` : ''}.`,
    lcpVideo: (time, file, size, owner) =>
      `The largest element on screen${time ? `, painted at ${time},` : ''} is a video${file ? `: ${file}` : ''}${size || owner ? ` (${[size, owner].filter(Boolean).join(', ')})` : ''}.`,
    lcpText: (time, label) => `The largest element on screen${time ? `, painted at ${time},` : ''} is text${label ? `: “${label}”` : ''}.`,
  },
  noPieces: 'Gambit found no apps or third-party tags on this page.',
  moreUrls: n => `and ${n} more`,
  morePieces: n => `Show ${n} lighter apps and tags`,
  leftoversTitle: 'Possible leftovers',
  leftoversIntro:
    'Code that often stays behind when an app is uninstalled or replaced. These are hints, not certainties: check each one before removing anything.',
  noLeftovers: 'No possible leftovers found.',
  leftover: {
    'failing-requests': {
      title: (_l, names) => `Failing requests from ${names}`,
      body: 'Files that return an error can mean the app was removed but its code is still in the theme, or that the app is misconfigured.',
    },
    'duplicate-library': {
      title: (l, names) => `${l.library} is loaded ${l.urls.length} times${names ? ` (${names})` : ''}`,
      body: 'Several copies of the same library usually come from apps that each bring their own, or from an old app whose copy was never removed.',
    },
    scripttag: {
      title: (l, names) =>
        l.pieceIds.length === 1 ? `${names} still loads through ScriptTag` : `${l.pieceIds.length} apps still load through ScriptTag: ${names}`,
      body: 'ScriptTag is the legacy way apps add code to a store. Apps you still use may rely on it; if you no longer use one of these apps, its script may have been left behind.',
    },
  },
  impactTitle: 'What you would gain',
  impactIntro: runs =>
    `Gambit loaded the page again with each app or tag blocked (${runs} ${runs === 1 ? 'run' : 'runs'} each) and compared medians. These are estimates.`,
  impactNoise:
    'Lighthouse results change from run to run, even on the same page. Gains marked “within noise” are smaller than that variation. Use --runs 3 or more for steadier estimates.',
  impactWithinNoise: 'within noise',
  impactNotRun: 'Run Gambit with --impact to estimate what you would win without each app.',
  impactColumns: {mainThread: 'Processor time', tbt: 'Time not responding', lcp: 'Until main content', score: 'Speed score', transfer: 'Data'},
  warnings: {
    'not-shopify': 'This page does not look like a Shopify store. Gambit can still group third-party code, but it cannot recognise apps.',
    headless:
      'This looks like a headless Shopify storefront (Hydrogen or similar): there is no Liquid theme or app blocks in the HTML, so apps can only be recognised by their domains.',
    'no-html': 'Lighthouse did not return the HTML of the page, so app blocks and ScriptTags could not be read.',
  },
  glossaryTitle: 'What each number means',
  glossary: n => [
    {
      term: 'Speed score',
      text: 'The Lighthouse performance score, from 0 to 100. Lighthouse is the tool from Google that Gambit uses to load the page. 90 or more is good; under 50 is poor.',
    },
    {
      term: 'Until the main content shows (LCP)',
      text: `How long the largest thing on the screen takes to appear, usually the main image or headline. ${limitText(n.pages, 'lcp', 'en')}`,
    },
    {
      term: 'Time the page cannot respond (TBT)',
      text: `How long, in total, the page is too busy running code to react if you tap something. ${limitText(n.pages, 'tbt', 'en')}`,
    },
    {
      term: 'Processor time',
      text: 'The time spent running code, applying styles and drawing the page while it loads. Lighthouse calls it main-thread work. It is the time Gambit shares out between apps, tags, the theme, the page and Shopify.',
    },
    {term: 'Data downloaded', text: 'The compressed size of every file the page downloads.'},
    {term: 'Requests', text: 'How many files and calls the page makes: scripts, images, styles, data...'},
    {
      term: 'Weight of an app or tag',
      text: `Very heavy: ${n.ms.veryHeavy} ms of processor time or ${n.kb.veryHeavy} KB of data, or more. Heavy: from ${n.ms.heavy} ms or ${n.kb.heavy} KB. A bit heavy: from ${n.ms.aBitHeavy} ms or ${n.kb.aBitHeavy} KB. Light: under all of these. Gambit uses whichever is worse.`,
    },
    {
      term: 'Verdict',
      text: `“Too heavy” when any app or tag is very heavy, or when together they take ${n.share.tooHeavy}% of the processor time or more. “Heavy” when any is heavy, or they take ${n.share.heavy}% or more. “Light” otherwise.`,
    },
    {
      term: 'If you remove it',
      text: 'With --impact, Gambit loads the page again with that app or tag blocked and measures the difference. Nothing changes in the store.',
    },
  ],
  methodTitle: 'How Gambit measures',
  method: formFactors => [
    formFactors.length > 1
      ? 'Gambit loads the page twice with Lighthouse: once in its mobile profile (a simulated mid-range phone on slow 4G) and once in its desktop profile (a desktop computer on a fast connection, with no processor slowdown). Each time it reads every request and the processor work recorded in the trace.'
      : formFactors[0] === 'desktop'
        ? 'Gambit loads the page once with Lighthouse in its desktop profile (a desktop computer on a fast connection, with no processor slowdown) and reads every request and the processor work recorded in the trace.'
        : 'Gambit loads the page once with Lighthouse in its mobile profile (a simulated mid-range phone on slow 4G) and reads every request and the processor work recorded in the trace.',
    'Each request is attributed to its source: app blocks and app embeds in the HTML, theme app extensions (cdn.shopify.com/extensions), web pixels, legacy ScriptTags, app proxies, the theme (/cdn/shop/t/), Shopify, and known vendors from the open third-party-web dataset. A file from a public CDN for libraries or fonts (jsDelivr, cdnjs, Google Fonts...) belongs to the app, tag or theme that loaded it. A request from an unknown domain belongs to the app whose script loaded it, or otherwise to a tag named after that domain.',
    formFactors.length > 1
      ? 'On mobile, processor time is the Lighthouse figure for main-thread work, multiplied by the simulated 4x slower processor. On desktop, it is the main-thread work recorded on the machine that ran the test. Inline scripts inside an app block count for that app, and the ones Shopify prints count for Shopify.'
      : formFactors[0] === 'desktop'
        ? 'Processor time is the main-thread work Lighthouse recorded on the machine that ran the test. Inline scripts inside an app block count for that app, and the ones Shopify prints count for Shopify.'
        : 'Processor time is the Lighthouse mobile figure for main-thread work, multiplied by the simulated 4x slower processor. Inline scripts inside an app block count for that app, and the ones Shopify prints count for Shopify.',
    'Web pixels run in sandboxes (workers or isolated iframes), so they use little processor time on the page; their requests still count.',
    ...(formFactors.length > 1
      ? ['The weight of each app and the verdict use the same limits on mobile and on desktop. They were set for a slower phone, so fewer apps look heavy on desktop. The page numbers use Lighthouse’s own limits for each profile.']
      : formFactors[0] === 'desktop'
        ? ['The weight of each app and the verdict use the same limits as the mobile report, which were set for a slower phone, so fewer apps look heavy on desktop. Compare desktop reports with each other, not with mobile ones. The page numbers use Lighthouse’s desktop limits.']
        : []),
  ],
  disclaimer:
    'Shopify is a trademark of Shopify Inc. Gambit is an independent open-source project and is not affiliated with, endorsed by or sponsored by Shopify Inc. App names come from the store HTML and may not match their App Store listing.',
  madeBy: version => `Gambit ${version} is open source (MIT), made by Red King Software:`,
  reportFor: 'Speed report for',
  skipLink: 'Skip to the report',
  profile: {mobile: 'mobile', desktop: 'desktop'},
  profileTitle: {mobile: 'Mobile', desktop: 'Desktop'},
  profileDetail: {mobile: 'a simulated mid-range phone on slow 4G', desktop: 'a desktop computer on a fast connection'},
  profileTabs: 'Device',
  pageKinds: {home: 'Home', collection: 'Collection', product: 'Product'},
  pages: {
    all: 'All pages',
    tabs: 'Pages',
    count: n => `${n} pages`,
    intro: 'Apps load where the theme or the app puts them, so each page carries its own. Here are the pages side by side; each one has its own tab with everything else.',
    numbersTitle: 'Numbers for each page',
    mapTitle: 'Apps and tags on each page',
    mapIntro: 'Processor time each app or tag takes on each page, with its weight there. A dash means it does not load on that page.',
    page: 'Page',
    verdict: 'Verdict',
    notLoaded: 'does not load',
    startWith: (name, amount, where) => `Start with ${name}: ${amount} on its own (${where}).`,
  },
  measured: (date, lighthouse, formFactors) =>
    `Measured ${date} on a simulated ${formFactors.map(f => (f === 'desktop' ? 'desktop computer' : 'phone')).join(' and ')} with Lighthouse ${lighthouse}`,
  startWith: (name, amount) => `Start with ${name}: ${amount} on its own.`,
  budget: {
    title: 'Budget',
    limits: {failOn: grade => `${grade} or worse`, time: limit => `time ≤ ${limit}`, data: limit => `data ≤ ${limit}`, share: limit => `share ≤ ${limit}`},
    within: 'Within budget.',
    grade: (name, grade, time, data) => `${name} is ${grade}: ${time} of processor time and ${data}.`,
    total: {
      time: (value, limit) => `Apps and tags take ${value} of processor time, over the ${limit} budget.`,
      data: (value, limit) => `Apps and tags load ${value}, over the ${limit} budget.`,
      share: (value, limit) => `Apps and tags take ${value} of the processor time, over the ${limit} budget.`,
    },
    heaviest: (name, value) => `The heaviest is ${name}, with ${value}.`,
  },
  themeStore: {
    title: 'Theme Store',
    rule: 'average score of 60 or more',
    heading: 'Theme Store speed',
    intro:
      'The Theme Store asks a theme for an average Lighthouse performance score of at least 60 across the home page, a product and a collection, on mobile and on desktop.',
    device: (device, average, pages) => `${device}: average ${average} (${pages}).`,
    pageScore: (page, score) => `${page} ${score}`,
    missing: (device, pages) => `${device}: no average, because there is no score for ${pages}.`,
    notMeasured: device => `Not measured on ${device}. The Theme Store asks for mobile and desktop: leave out --mobile and --desktop.`,
    runs: runs =>
      runs === 1
        ? 'Each score comes from one Lighthouse run. Shopify recommends the median of at least 3 runs: add --runs 3.'
        : runs < 3
          ? `Each score is the median of ${runs} Lighthouse runs. Shopify recommends at least 3: use --runs 3.`
          : `Each score is the median of ${runs} Lighthouse runs, as Shopify recommends.`,
    theme: name => `Theme measured: ${name}.`,
    otherTheme: (page, shown, wanted) => `${page}: Shopify showed ${shown}, not the theme in preview_theme_id (${wanted}).`,
    lab: 'A lab estimate with Lighthouse, not Shopify’s review. The score counts everything on the page, apps too: to check a theme, measure a store without apps, such as its demo store.',
    columns: {device: 'Device', average: 'Average', result: 'Result'},
    result: {passed: 'Reaches 60', failed: 'Under 60', none: 'No average'},
    list: items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`),
  },
  appCheck: {
    title: 'Built for Shopify',
    rule: 'lowers the score by 10 points or less',
    heading: 'Built for Shopify speed',
    intro:
      'Built for Shopify asks that an app not lower the store’s Lighthouse performance score by more than 10 points. Shopify weights the mobile score of the home page (17%), a product (40%) and a collection (43%), before and after installing the app.',
    lowers: (app, points, without, withIt) => `${app} lowers the mobile score by ${points} ${points === '1' ? 'point' : 'points'}: ${without} without it, ${withIt} with it.`,
    doesNotLower: (app, without, withIt) => `${app} does not lower the mobile score: ${without} without it, ${withIt} with it.`,
    pages: list => `Without it → with it: ${list}.`,
    pageScores: (page, without, withIt) => `${page} ${without} → ${withIt}`,
    missing: pages => `No weighted score, because there is no score for ${pages}.`,
    notMobile: 'Not measured on mobile. Built for Shopify uses the mobile score: leave out --desktop.',
    notFound: (app, others) =>
      others ? `Gambit found no app or tag called “${app}” on these pages. It found ${others}: use one of those names.` : `Gambit found no app or tag called “${app}” on these pages, nor any other.`,
    notOnPage: pages => `Not found on ${pages}: it counts as no change there.`,
    blocked: names => `Blocked to measure without it: ${names}.`,
    runs: runs =>
      runs === 1
        ? 'Each score comes from one Lighthouse run, with the app and without it. Scores vary between runs, and Shopify suggests averaging a few: add --runs 3.'
        : runs < 3
          ? `Each score is the median of ${runs} Lighthouse runs, with the app and without it. Scores vary between runs: use --runs 3 or more.`
          : `Each score is the median of ${runs} Lighthouse runs, with the app and without it.`,
    lab: 'A lab estimate with Lighthouse, not Shopify’s review. Gambit blocks the app’s files instead of uninstalling it, so code the app adds to the theme still loads, and the real drop can be larger. Shopify compares the store before and after installing the app. To check your own app, measure a development store with a clean theme, such as Horizon, and no other apps.',
    columns: {page: 'Page', weight: 'Weight', without: 'Without the app', with: 'With the app', change: 'Change'},
    weighted: 'Weighted score',
    list: items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`),
  },
  amountTime: value => `${value} of processor time`,
  amountBytes: value => `${value} downloaded`,
  names: {
    appPixel: id => `App pixel ${id}`,
    namedPixel: owner => `Pixel · ${owner}`,
    customPixel: id => `Custom pixel ${id}`,
    appExtension: id => `App extension ${id}`,
    appProxy: path => `App proxy ${path}`,
  },
  cli: {
    loading: (url, formFactors) => `Analysing ${url} on ${en.cli.profiles(formFactors)}`,
    loadingPages: (host, pages, formFactors) => `Analysing ${pages} pages of ${host} on ${en.cli.profiles(formFactors)}`,
    pageLine: (title, url) => `${title}: ${url}`,
    noPage: title => `${title}: none of the pages measured links to one, so it is left out.`,
    pageFailed: (title, message) => `${title} could not be measured and is left out: ${message}`,
    pagesWithOneUrl: '--pages finds the other pages from one address: give only one, or list every page you want without --pages.',
    appNeedsName: '--app needs the name of an app or tag, as the report shows it: --app klaviyo.',
    appOnDesktop: '--app measures on mobile, as Shopify does: leave out --desktop, or add --mobile.',
    otherStore: (url, first) => `${url} is not on the same store as ${first}: every page must be from one store.`,
    baseline: (run, of) => (of > 1 ? `Loading the store with Lighthouse (run ${run} of ${of})...` : 'Loading the store with Lighthouse...'),
    analysed: 'Attributing requests and processor time...',
    impactPlan: (pieces, runs, minutes) =>
      `Impact: blocking ${pieces} ${pieces === 1 ? 'app or tag' : 'apps and tags'} one by one (${runs} Lighthouse runs, about ${minutes} min). Use --impact-top to test fewer.`,
    appPlan: (runs, minutes) => `Built for Shopify: measuring again without the app (${runs} Lighthouse ${runs === 1 ? 'run' : 'runs'}, about ${minutes} min).`,
    appNotOnPage: 'Built for Shopify: the app is not on this page.',
    impact: (name, index, of, run, runs) => `  [${index}/${of}] without ${name}${runs > 1 ? ` (run ${run} of ${runs})` : ''}`,
    live: {
      load: {running: 'Loading the store with Lighthouse', done: 'Store loaded with Lighthouse'},
      loadPage: {running: 'Loading the page with Lighthouse', done: 'Page loaded with Lighthouse'},
      runOf: (run, of) => ` (run ${run} of ${of})`,
      impact: (name, index, of) => ({running: `Measuring without ${name} (${index} of ${of})`, done: `Measured without ${name} (${index} of ${of})`}),
      pdf: {running: 'Making the PDF', done: 'PDF ready'},
      left: time => `about ${time} left`,
    },
    saved: path => `Saved ${path}`,
    topPieces: 'Heaviest apps and tags',
    columns: {weight: 'Weight', piece: 'App or tag', time: 'Time', data: 'Data', impact: 'Without it'},
    nothing: 'none',
    weightOn: profile => `weight on ${profile}`,
    startWithOn: (name, amount, profile) => `Start with ${name}: ${amount} on its own, on ${profile}.`,
    profiles: formFactors => formFactors.map(f => en.profile[f]).join(' and '),
    sections: {verdict: 'Verdict', numbers: 'Page numbers'},
    pagesSections: {verdict: 'Verdict by page', map: 'App map', numbers: 'Numbers for each page'},
    verdictNote: 'Share of the processor time that apps and tags take on each page.',
    mapNote: 'processor time on each page',
    mapLegend: {heavy: 'heavy or very heavy', aBitHeavy: 'a bit heavy', light: 'light', notLoaded: 'not loaded'},
    numberColumns: {score: 'Speed', lcp: 'Main content', tbt: 'Unresponsive', transfer: 'Data'},
    appsShare: percent => `${percent} of processor time on apps`,
    moreLeftovers: n => `and ${n} more in the HTML report`,
    saveAsk: 'Save the report? h = HTML, p = PDF, j = JSON, several at once (hp), Enter = no: ',
    saveInvalid: 'Type h, p or j, or several of them (hp), or press Enter to skip.',
    folderAsk: folder => `Folder (Enter = ${folder}): `,
    saveHint: 'Nothing saved. To save the report, add --save html,pdf,json (and --out <folder>).',
    makingPdf: 'Making the PDF...',
    badSave: value => `--save takes html, pdf, json or all, separated by commas (got "${value}")`,
    badFailOn: value => `--fail-on takes a-bit-heavy, heavy or very-heavy (got "${value}")`,
    badBudget: value => `--budget takes limits such as time=500ms, data=500kb and share=25%, separated by commas, each once (got "${value}")`,
    unexpanded: (path, typed, name) =>
      `The folder "${path}" still contains ${typed}: the terminal did not replace it. In the Command Prompt (cmd) write %${name}%; in PowerShell, $env:${name}.`,
    cannotUse: (path, reason) => `Cannot save in "${path}": ${reason}.`,
    outReason: {create: 'the folder cannot be created', notFolder: 'it is a file, not a folder', noWrite: 'there is no permission to write there'},
    help: `Usage: gambit <store-url> [options]
       gambit <page-url> <page-url>... [options]
       gambit compare <before.json> <after.json> [--lang en|es] [--json] [--out <dir>]

Measures which apps and third-party tags slow down a Shopify store, using
Lighthouse on mobile and desktop. Shows the results here, then asks whether
to save the report as HTML, PDF or JSON.

Several pages of one store (several addresses, or --pages) are measured on
mobile only: add --desktop for desktop, or --mobile --desktop for both.

Options:
  --pages             Also measure a collection and a product found on the store
  --theme-store       Check the Theme Store speed requirement: an average score
                      of 60 on the home page, a collection and a product, on
                      mobile and desktop
  --app <name>        Check the Built for Shopify speed limit for this app: it
                      may lower the mobile score by 10 points at most
  --mobile            Measure only with Lighthouse's mobile profile
  --desktop           Measure only with Lighthouse's desktop profile
  --save <formats>    Save without asking: html, pdf, json or all (--save html,pdf)
  --out <dir>         Folder for the saved files (default: current folder)
  --impact            Measure again with each app blocked and estimate the gain
  --impact-top <n>    With --impact, only test the n heaviest apps and tags
  --runs <n>          Lighthouse runs per page; the report uses the median run
                      (default 1)
  --lang <en|es>      Language (default en)
  --json              Print the JSON to stdout instead of the summary
  --fail-on <grade>   Exit with code 3 if an app or tag is this heavy or more:
                      a-bit-heavy, heavy or very-heavy
  --budget <limits>   Exit with code 3 if all apps and tags together go over
                      these limits: time=500ms,data=500kb,share=25%
  --chrome-path <p>   Chrome or Chromium to use
  -h, --help          Show this help
  -v, --version       Show the version

Exit codes: 0 done, 1 the measurement failed, 2 invalid arguments,
3 over budget (--fail-on or --budget), under the Theme Store score, or over
the Built for Shopify limit.

Examples:
  npx @red-king-software/gambit yourstore.com
  npx @red-king-software/gambit yourstore.com --pages
  npx @red-king-software/gambit yourstore.com --mobile --save html,pdf --out reports
  npx @red-king-software/gambit yourstore.com --mobile --fail-on heavy --budget time=1s
  npx @red-king-software/gambit yourtheme.myshopify.com --theme-store --runs 3
  npx @red-king-software/gambit yourstore.myshopify.com --app "your app" --runs 3`,
    failed: message => `Gambit could not finish: ${message}`,
  },
};

const es: Strings = {
  tagline: 'Descubre qué apps hacen lenta tu tienda Shopify.',
  compare: {
    title: 'Antes y después',
    columns: {before: 'Antes', after: 'Después', change: 'Cambio'},
    processor: 'Tiempo de procesador',
    appsShare: 'Apps y etiquetas',
    points: (value, text) => `${text} ${Math.abs(value) === 1 ? 'punto' : 'puntos'}`,
    gone: n => `Ya no cargan (${n})`,
    added: n => `Nuevas (${n})`,
    more: n => `y ${n} más en el archivo JSON`,
    changed: 'Los mayores cambios',
    nothingChanged: 'Ninguna app ni etiqueta cambió más que el ruido.',
    withinNoise: 'dentro del ruido',
    noise: 'Cada informe es una sola carga, y dos cargas de la misma página sin cambios también difieren. Los cambios marcados «dentro del ruido» son menores que lo que medimos entre dos cargas así en 9 de cada 10 casos. Compara informes hechos en la misma máquina y la misma red.',
    warnings: {
      'different-page': 'Los dos informes son de páginas distintas.',
      'different-profile': 'Un informe es de móvil y el otro de escritorio: compara lo mismo con lo mismo.',
      'different-lighthouse': 'Los informes son de versiones distintas de Lighthouse.',
      'before-is-newer': 'El informe de «antes» es más reciente que el de «después»: revisa el orden.',
    },
    saved: path => `Guardado ${path}`,
    usage: 'Uso: gambit compare <antes.json> <después.json> [--lang en|es] [--json] [--out <carpeta>]',
    unreadable: path => `${path} no es un informe JSON de Gambit`,
  },
  verdict: {light: 'Las apps pesan poco', heavy: 'Las apps pesan bastante', 'too-heavy': 'Las apps pesan demasiado'},
  verdictLine: {
    light: 'Ninguna app ni etiqueta es pesada y entre todas se llevan menos de una cuarta parte del tiempo de procesador.',
    heavy: 'Al menos una app o etiqueta es pesada, o entre todas se llevan una cuarta parte del tiempo de procesador o más.',
    'too-heavy': 'Al menos una app o etiqueta es muy pesada, o entre todas se llevan la mitad del tiempo de procesador o más.',
  },
  grade: {'very-heavy': 'Muy pesada', heavy: 'Pesada', 'a-bit-heavy': 'Algo pesada', light: 'Ligera'},
  rating: {good: 'Bien', average: 'Mejorable', poor: 'Mal'},
  kind: {
    app: 'App',
    tag: 'Etiqueta de terceros',
    theme: 'Tema',
    page: 'Página',
    content: 'Contenido de la tienda',
    shopify: 'Shopify',
    browser: 'Navegador',
  },
  ownerName: (kind, themeName, headless) =>
    ({
      app: 'App',
      tag: 'Etiqueta',
      theme: headless ? 'Código de la tienda' : themeName ? `Tema · ${themeName}` : 'Tema',
      page: 'Página (HTML, estilos, scripts en línea)',
      content: 'Contenido de la tienda (imágenes, archivos)',
      shopify: 'Plataforma Shopify',
      browser: 'Navegador (sin atribuir)',
    })[kind],
  evidence: {
    'app-block': 'bloque de app en el HTML',
    extension: 'extensión de tema de la app',
    scripttag: 'ScriptTag (antiguo)',
    'web-pixel': 'píxel web',
    'app-proxy': 'proxy de app',
    'third-party-web': 'proveedor conocido',
    initiator: 'cargado por sus scripts',
    'name-match': 'por nombre',
    host: 'dominio',
    'theme-path': 'archivos del tema',
    shopify: 'Shopify',
    document: 'documento HTML',
    'video-player': 'reproductor de vídeo puesto por el tema',
    'pasted-code': 'código pegado en el tema',
    'config-id': 'nombrado por un ID de su configuración',
  },
  shareSummary: (pieces, percent) =>
    pieces === 0
      ? 'Ninguna app ni etiqueta usa tiempo de procesador mientras carga la página.'
      : `${pieces} ${pieces === 1 ? 'app o etiqueta se lleva' : 'apps y etiquetas se llevan'} el ${percent} del tiempo de procesador mientras carga la página.`,
  shareTitle: '¿Quién se lleva el tiempo?',
  shareIntro: (total, formFactor) =>
    formFactor === 'desktop'
      ? `Tiempo de procesador de un ordenador mientras carga la página: ${total} en total.`
      : `Tiempo de procesador de un móvil de gama media mientras carga la página: ${total} en total.`,
  shareApps: 'Apps y etiquetas',
  metrics: {
    score: 'Nota de velocidad',
    lcp: 'Hasta ver lo principal',
    tbt: 'Tiempo sin responder',
    mainThread: 'Tiempo de procesador',
    transfer: 'Datos descargados',
    requests: 'Peticiones',
    cls: 'Saltos de diseño',
    fcp: 'Hasta ver algo',
  },
  metricHint: {score: 'Lighthouse', lcp: 'LCP', tbt: 'TBT', transfer: 'toda la página'},
  table: {
    piece: 'App o etiqueta',
    part: 'Parte de la página',
    weight: 'Peso',
    mainThread: 'Tiempo de procesador',
    transfer: 'Datos',
    requests: 'Peticiones',
    impact: 'Si la quitas',
    how: 'Cómo lo sabe Gambit',
    showFiles: n => `Ver archivos (${n})`,
    hideFiles: 'Ocultar archivos',
    notMeasured: 'sin medir',
  },
  piecesTitle: 'Apps y etiquetas',
  piecesIntro: 'De más a menos pesada. «Ver archivos» muestra lo que carga cada una y cómo supo Gambit que era suya.',
  otherTitle: 'El resto de la página',
  otherIntro: 'Código que no es de ninguna app ni etiqueta: el tema, la propia página, Shopify y el trabajo que el navegador no asocia a ningún archivo.',
  media: {
    title: 'Tema y multimedia',
    intro: 'Lo que carga la página aparte de las apps y las etiquetas: el código del propio tema y las imágenes, vídeos y fuentes de la tienda. Cada archivo tiene un peso, con la misma escala que las apps. Esta sección no cambia el veredicto.',
    groups: {themeCode: 'Código del tema', storefrontCode: 'Código de la tienda', images: 'Imágenes', videos: 'Vídeos', fonts: 'Fuentes'},
    grade: {'very-heavy': 'Muy pesado', heavy: 'Pesado', 'a-bit-heavy': 'Algo pesado', light: 'Ligero'},
    files: 'Archivos',
    fileCount: n => (n === 1 ? '1 archivo' : `${n} archivos`),
    heaviest: 'Archivos más pesados',
    themePlayer: 'Reproductor del tema',
    lcpImage: (time, file, size, owner) =>
      `El elemento más grande de la pantalla${time ? `, que aparece a los ${time},` : ''} es una imagen${file ? `: ${file}` : ''}${size || owner ? ` (${[size, owner].filter(Boolean).join(', ')})` : ''}.`,
    lcpVideo: (time, file, size, owner) =>
      `El elemento más grande de la pantalla${time ? `, que aparece a los ${time},` : ''} es un vídeo${file ? `: ${file}` : ''}${size || owner ? ` (${[size, owner].filter(Boolean).join(', ')})` : ''}.`,
    lcpText: (time, label) => `El elemento más grande de la pantalla${time ? `, que aparece a los ${time},` : ''} es un texto${label ? `: «${label}»` : ''}.`,
  },
  noPieces: 'Gambit no encontró apps ni etiquetas de terceros en esta página.',
  moreUrls: n => `y ${n} más`,
  morePieces: n => `Ver otras ${n} apps y etiquetas más ligeras`,
  leftoversTitle: 'Posibles restos',
  leftoversIntro:
    'Código que suele quedarse cuando se desinstala o se cambia una app. Son pistas, no certezas: compruébalas antes de quitar nada.',
  noLeftovers: 'No se han encontrado posibles restos.',
  leftover: {
    'failing-requests': {
      title: (_l, names) => `Peticiones que fallan de ${names}`,
      body: 'Si sus archivos devuelven error, puede que la app se quitara pero su código siga en el tema, o que la app esté mal configurada.',
    },
    'duplicate-library': {
      title: (l, names) => `${l.library} se carga ${l.urls.length} veces${names ? ` (${names})` : ''}`,
      body: 'Varias copias de la misma librería suelen venir de apps que traen la suya o de una app antigua cuya copia nunca se quitó.',
    },
    scripttag: {
      title: (l, names) =>
        l.pieceIds.length === 1 ? `${names} sigue cargando por ScriptTag` : `${l.pieceIds.length} apps siguen cargando por ScriptTag: ${names}`,
      body: 'ScriptTag es la forma antigua de añadir código de apps a una tienda. Algunas apps en uso aún lo usan; si ya no usas alguna de estas apps, su script puede ser un resto.',
    },
  },
  impactTitle: 'Lo que ganarías',
  impactIntro: runs =>
    `Gambit volvió a cargar la página bloqueando cada app o etiqueta (${runs} ${runs === 1 ? 'medición' : 'mediciones'} por cada una) y comparó medianas. Son estimaciones.`,
  impactNoise:
    'Los resultados de Lighthouse cambian de una medición a otra, incluso en la misma página. Las ganancias marcadas «dentro del ruido» son menores que esa variación. Usa --runs 3 o más para estimaciones más estables.',
  impactWithinNoise: 'dentro del ruido',
  impactNotRun: 'Ejecuta Gambit con --impact para estimar lo que ganarías sin cada app.',
  impactColumns: {mainThread: 'Tiempo de procesador', tbt: 'Tiempo sin responder', lcp: 'Hasta ver lo principal', score: 'Nota', transfer: 'Datos'},
  warnings: {
    'not-shopify': 'Esta página no parece una tienda Shopify. Gambit puede agrupar el código de terceros, pero no reconocer apps.',
    headless:
      'Parece una tienda Shopify headless (Hydrogen o similar): el HTML no tiene tema Liquid ni bloques de app, así que las apps solo se reconocen por su dominio.',
    'no-html': 'Lighthouse no devolvió el HTML de la página, así que no se pudieron leer los bloques de app ni los ScriptTag.',
  },
  glossaryTitle: 'Qué significa cada cifra',
  glossary: n => [
    {
      term: 'Nota de velocidad',
      text: 'La puntuación de rendimiento de Lighthouse, de 0 a 100. Lighthouse es la herramienta de Google con la que Gambit carga la página. 90 o más está bien; menos de 50, mal.',
    },
    {
      term: 'Hasta ver lo principal (LCP)',
      text: `Lo que tarda en aparecer lo más grande de la pantalla, normalmente la imagen o el titular principal. ${limitText(n.pages, 'lcp', 'es')}`,
    },
    {
      term: 'Tiempo sin responder (TBT)',
      text: `Cuánto tiempo, en total, la página está tan ocupada ejecutando código que no reaccionaría si tocaras algo. ${limitText(n.pages, 'tbt', 'es')}`,
    },
    {
      term: 'Tiempo de procesador',
      text: 'El tiempo que se dedica a ejecutar código, aplicar estilos y dibujar la página mientras carga. Lighthouse lo llama trabajo del hilo principal. Es el tiempo que Gambit reparte entre apps, etiquetas, el tema, la página y Shopify.',
    },
    {term: 'Datos descargados', text: 'Lo que pesan, comprimidos, todos los archivos que descarga la página.'},
    {term: 'Peticiones', text: 'Cuántos archivos y llamadas hace la página: scripts, imágenes, estilos, datos...'},
    {
      term: 'Peso de una app o etiqueta',
      text: `Muy pesada: ${n.ms.veryHeavy} ms de procesador o ${n.kb.veryHeavy} KB de datos, o más. Pesada: desde ${n.ms.heavy} ms o ${n.kb.heavy} KB. Algo pesada: desde ${n.ms.aBitHeavy} ms o ${n.kb.aBitHeavy} KB. Ligera: por debajo de todo esto. Gambit usa lo que sea peor.`,
    },
    {
      term: 'Veredicto',
      text: `«Pesan demasiado» si alguna app o etiqueta es muy pesada, o si entre todas se llevan el ${n.share.tooHeavy} % del tiempo de procesador o más. «Pesan bastante» si alguna es pesada, o si se llevan el ${n.share.heavy} % o más. «Pesan poco» en los demás casos.`,
    },
    {
      term: 'Si la quitas',
      text: 'Con --impact, Gambit vuelve a cargar la página bloqueando esa app o etiqueta y mide la diferencia. En la tienda no cambia nada.',
    },
  ],
  methodTitle: 'Cómo mide Gambit',
  method: formFactors => [
    formFactors.length > 1
      ? 'Gambit carga la página dos veces con Lighthouse: una en su perfil móvil (un móvil de gama media simulado con 4G lenta) y otra en su perfil de escritorio (un ordenador con una conexión rápida y sin ralentizar el procesador). Cada vez lee todas las peticiones y el trabajo del procesador que registra la traza.'
      : formFactors[0] === 'desktop'
        ? 'Gambit carga la página una vez con Lighthouse en su perfil de escritorio (un ordenador con una conexión rápida y sin ralentizar el procesador) y lee todas las peticiones y el trabajo del procesador que registra la traza.'
        : 'Gambit carga la página una vez con Lighthouse en su perfil móvil (un móvil de gama media simulado con 4G lenta) y lee todas las peticiones y el trabajo del procesador que registra la traza.',
    'Cada petición se atribuye a su origen: bloques de app y app embeds del HTML, extensiones de tema (cdn.shopify.com/extensions), píxeles web, ScriptTag antiguos, proxies de app, el tema (/cdn/shop/t/), Shopify y proveedores conocidos del conjunto abierto third-party-web. Un archivo de una CDN pública de librerías o fuentes (jsDelivr, cdnjs, Google Fonts...) es de la app, la etiqueta o el tema que lo cargó. Una petición a un dominio desconocido es de la app cuyo script la cargó o, si no, de una etiqueta con el nombre de ese dominio.',
    formFactors.length > 1
      ? 'En móvil, el tiempo de procesador es la cifra de Lighthouse para el trabajo del hilo principal, multiplicada por el procesador 4 veces más lento que simula. En escritorio, es el trabajo del hilo principal registrado en el ordenador que hizo la prueba. Los scripts en línea dentro de un bloque de app cuentan para esa app, y los que escribe Shopify, para Shopify.'
      : formFactors[0] === 'desktop'
        ? 'El tiempo de procesador es el trabajo del hilo principal que Lighthouse registró en el ordenador que hizo la prueba. Los scripts en línea dentro de un bloque de app cuentan para esa app, y los que escribe Shopify, para Shopify.'
        : 'El tiempo de procesador es la cifra móvil de Lighthouse para el trabajo del hilo principal, multiplicada por el procesador 4 veces más lento que simula. Los scripts en línea dentro de un bloque de app cuentan para esa app, y los que escribe Shopify, para Shopify.',
    'Los píxeles web se ejecutan aislados (workers o iframes aparte), así que apenas usan tiempo de procesador en la página; sus peticiones sí cuentan.',
    ...(formFactors.length > 1
      ? ['El peso de cada app y el veredicto usan los mismos límites en móvil y en escritorio. Están pensados para un móvil más lento, así que en escritorio menos apps parecen pesadas. Las cifras de la página usan los límites de Lighthouse para cada perfil.']
      : formFactors[0] === 'desktop'
        ? ['El peso de cada app y el veredicto usan los mismos límites que el informe móvil, pensados para un móvil más lento, así que en escritorio menos apps parecen pesadas. Compara informes de escritorio entre sí, no con los de móvil. Las cifras de la página usan los límites de escritorio de Lighthouse.']
        : []),
  ],
  disclaimer:
    'Shopify es una marca registrada de Shopify Inc. Gambit es un proyecto de código abierto independiente, sin relación con Shopify Inc. ni respaldado o patrocinado por ella. Los nombres de las apps salen del HTML de la tienda y pueden no coincidir con su ficha en la App Store.',
  madeBy: version => `Gambit ${version} es código abierto (MIT), hecho por Red King Software:`,
  reportFor: 'Informe de velocidad de',
  skipLink: 'Saltar al informe',
  profile: {mobile: 'móvil', desktop: 'escritorio'},
  profileTitle: {mobile: 'Móvil', desktop: 'Escritorio'},
  profileDetail: {mobile: 'un móvil de gama media simulado con 4G lenta', desktop: 'un ordenador con una conexión rápida'},
  profileTabs: 'Dispositivo',
  pageKinds: {home: 'Inicio', collection: 'Colección', product: 'Producto'},
  pages: {
    all: 'Todas las páginas',
    tabs: 'Páginas',
    count: n => `${n} páginas`,
    intro: 'Cada app carga donde la ponen el tema o la propia app, así que cada página lleva las suyas. Aquí están las páginas una al lado de otra; cada una tiene su pestaña con todo lo demás.',
    numbersTitle: 'Cifras de cada página',
    mapTitle: 'Apps y etiquetas en cada página',
    mapIntro: 'Tiempo de procesador que se lleva cada app o etiqueta en cada página, con su peso allí. Un guion significa que no carga en esa página.',
    page: 'Página',
    verdict: 'Veredicto',
    notLoaded: 'no carga',
    startWith: (name, amount, where) => `Empieza por ${name}: ${amount} por sí sola (${where}).`,
  },
  measured: (date, lighthouse, formFactors) =>
    formFactors.length > 1
      ? `Medido el ${date} en un móvil y un ordenador simulados con Lighthouse ${lighthouse}`
      : `Medido el ${date} en ${formFactors[0] === 'desktop' ? 'un ordenador simulado' : 'un móvil simulado'} con Lighthouse ${lighthouse}`,
  startWith: (name, amount) => `Empieza por ${name}: ${amount} por sí sola.`,
  budget: {
    title: 'Límites',
    limits: {failOn: grade => `${grade} o más`, time: limit => `tiempo ≤ ${limit}`, data: limit => `datos ≤ ${limit}`, share: limit => `parte ≤ ${limit}`},
    within: 'Dentro de los límites.',
    grade: (name, grade, time, data) => `${name} es ${grade}: ${time} de tiempo de procesador y ${data}.`,
    total: {
      time: (value, limit) => `Las apps y etiquetas usan ${value} de tiempo de procesador, por encima del límite de ${limit}.`,
      data: (value, limit) => `Las apps y etiquetas cargan ${value}, por encima del límite de ${limit}.`,
      share: (value, limit) => `Las apps y etiquetas se llevan el ${value} del tiempo de procesador, por encima del límite del ${limit}.`,
    },
    heaviest: (name, value) => `La que más pesa es ${name}, con ${value}.`,
  },
  themeStore: {
    title: 'Theme Store',
    rule: 'puntuación media de 60 o más',
    heading: 'Velocidad para la Theme Store',
    intro:
      'La Theme Store pide a un tema una puntuación media de rendimiento de Lighthouse de al menos 60 entre la página de inicio, un producto y una colección, en móvil y en escritorio.',
    device: (device, average, pages) => `${device}: media de ${average} (${pages}).`,
    pageScore: (page, score) => `${page} ${score}`,
    missing: (device, pages) => `${device}: sin media, porque no hay puntuación de ${pages}.`,
    notMeasured: device => `No se ha medido en ${device}. La Theme Store pide móvil y escritorio: quita --mobile y --desktop.`,
    runs: runs =>
      runs === 1
        ? 'Cada puntuación sale de una medición de Lighthouse. Shopify recomienda la mediana de al menos 3: añade --runs 3.'
        : runs < 3
          ? `Cada puntuación es la mediana de ${runs} mediciones de Lighthouse. Shopify recomienda al menos 3: usa --runs 3.`
          : `Cada puntuación es la mediana de ${runs} mediciones de Lighthouse, como recomienda Shopify.`,
    theme: name => `Tema medido: ${name}.`,
    otherTheme: (page, shown, wanted) => `${page}: Shopify ha mostrado ${shown}, no el tema de preview_theme_id (${wanted}).`,
    lab: 'Es una estimación de laboratorio con Lighthouse, no la revisión de Shopify. La puntuación cuenta todo lo que hay en la página, también las apps: para comprobar un tema, mide una tienda sin apps, como su tienda de demostración.',
    columns: {device: 'Dispositivo', average: 'Media', result: 'Resultado'},
    result: {passed: 'Llega a 60', failed: 'Por debajo de 60', none: 'Sin media'},
    list: items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`),
  },
  appCheck: {
    title: 'Built for Shopify',
    rule: 'baja la puntuación 10 puntos o menos',
    heading: 'Velocidad para Built for Shopify',
    intro:
      'Built for Shopify pide que una app no baje más de 10 puntos la puntuación de rendimiento de Lighthouse de la tienda. Shopify pondera la puntuación en móvil de la página de inicio (17 %), un producto (40 %) y una colección (43 %), antes y después de instalar la app.',
    lowers: (app, points, without, withIt) => `${app} baja la puntuación en móvil ${points} ${points === '1' ? 'punto' : 'puntos'}: ${without} sin ella, ${withIt} con ella.`,
    doesNotLower: (app, without, withIt) => `${app} no baja la puntuación en móvil: ${without} sin ella, ${withIt} con ella.`,
    pages: list => `Sin ella → con ella: ${list}.`,
    pageScores: (page, without, withIt) => `${page} ${without} → ${withIt}`,
    missing: pages => `Sin puntuación ponderada, porque no hay puntuación de ${pages}.`,
    notMobile: 'No se ha medido en móvil. Built for Shopify usa la puntuación en móvil: quita --desktop.',
    notFound: (app, others) =>
      others
        ? `Gambit no ha encontrado ninguna app ni etiqueta llamada «${app}» en estas páginas. Ha encontrado ${others}: usa uno de esos nombres.`
        : `Gambit no ha encontrado ninguna app ni etiqueta llamada «${app}» en estas páginas, ni ninguna otra.`,
    notOnPage: pages => `No está en ${pages}: ahí cuenta como sin cambio.`,
    blocked: names => `Bloqueado para medir sin ella: ${names}.`,
    runs: runs =>
      runs === 1
        ? 'Cada puntuación sale de una medición de Lighthouse, con la app y sin ella. Las puntuaciones cambian entre mediciones, y Shopify sugiere promediar varias: añade --runs 3.'
        : runs < 3
          ? `Cada puntuación es la mediana de ${runs} mediciones de Lighthouse, con la app y sin ella. Las puntuaciones cambian entre mediciones: usa --runs 3 o más.`
          : `Cada puntuación es la mediana de ${runs} mediciones de Lighthouse, con la app y sin ella.`,
    lab: 'Es una estimación de laboratorio con Lighthouse, no la revisión de Shopify. Gambit bloquea los archivos de la app en vez de desinstalarla, así que el código que la app añade al tema sigue cargando y la bajada real puede ser mayor. Shopify compara la tienda antes y después de instalar la app. Para comprobar tu propia app, mide una tienda de desarrollo con un tema limpio, como Horizon, y sin otras apps.',
    columns: {page: 'Página', weight: 'Peso', without: 'Sin la app', with: 'Con la app', change: 'Cambio'},
    weighted: 'Puntuación ponderada',
    list: items => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`),
  },
  amountTime: value => `${value} de procesador`,
  amountBytes: value => `${value} descargados`,
  names: {
    appPixel: id => `Píxel de app ${id}`,
    namedPixel: owner => `Píxel · ${owner}`,
    customPixel: id => `Píxel personalizado ${id}`,
    appExtension: id => `Extensión de app ${id}`,
    appProxy: path => `Proxy de app ${path}`,
  },
  cli: {
    loading: (url, formFactors) => `Analizando ${url} en ${es.cli.profiles(formFactors)}`,
    loadingPages: (host, pages, formFactors) => `Analizando ${pages} páginas de ${host} en ${es.cli.profiles(formFactors)}`,
    pageLine: (title, url) => `${title}: ${url}`,
    noPage: title => `${title}: ninguna de las páginas medidas enlaza a una, así que queda fuera.`,
    pageFailed: (title, message) => `${title} no se pudo medir y queda fuera: ${message}`,
    pagesWithOneUrl: '--pages busca las demás páginas a partir de una dirección: da solo una, o escribe todas las páginas que quieras sin --pages.',
    appNeedsName: '--app necesita el nombre de una app o etiqueta, como lo muestra el informe: --app klaviyo.',
    appOnDesktop: '--app mide en móvil, como Shopify: quita --desktop, o añade --mobile.',
    otherStore: (url, first) => `${url} no es de la misma tienda que ${first}: todas las páginas tienen que ser de una tienda.`,
    baseline: (run, of) => (of > 1 ? `Cargando la tienda con Lighthouse (medición ${run} de ${of})...` : 'Cargando la tienda con Lighthouse...'),
    analysed: 'Atribuyendo peticiones y tiempo de procesador...',
    impactPlan: (pieces, runs, minutes) =>
      `Impacto: bloqueando ${pieces} ${pieces === 1 ? 'app o etiqueta' : 'apps y etiquetas'} de una en una (${runs} mediciones de Lighthouse, unos ${minutes} min). Usa --impact-top para probar menos.`,
    appPlan: (runs, minutes) => `Built for Shopify: midiendo otra vez sin la app (${runs} ${runs === 1 ? 'medición' : 'mediciones'} de Lighthouse, unos ${minutes} min).`,
    appNotOnPage: 'Built for Shopify: la app no está en esta página.',
    impact: (name, index, of, run, runs) => `  [${index}/${of}] sin ${name}${runs > 1 ? ` (medición ${run} de ${runs})` : ''}`,
    live: {
      load: {running: 'Cargando la tienda con Lighthouse', done: 'Tienda cargada con Lighthouse'},
      loadPage: {running: 'Cargando la página con Lighthouse', done: 'Página cargada con Lighthouse'},
      runOf: (run, of) => ` (medición ${run} de ${of})`,
      impact: (name, index, of) => ({running: `Midiendo sin ${name} (${index} de ${of})`, done: `Medido sin ${name} (${index} de ${of})`}),
      pdf: {running: 'Generando el PDF', done: 'PDF listo'},
      left: time => `quedan unos ${time}`,
    },
    saved: path => `Guardado ${path}`,
    topPieces: 'Apps y etiquetas más pesadas',
    columns: {weight: 'Peso', piece: 'App o etiqueta', time: 'Tiempo', data: 'Datos', impact: 'Sin ella'},
    nothing: 'ninguna',
    weightOn: profile => `peso en ${profile}`,
    startWithOn: (name, amount, profile) => `Empieza por ${name}: ${amount} por sí sola, en ${profile}.`,
    profiles: formFactors => formFactors.map(f => es.profile[f]).join(' y '),
    sections: {verdict: 'Veredicto', numbers: 'Cifras de la página'},
    pagesSections: {verdict: 'Veredicto por página', map: 'Mapa de apps', numbers: 'Cifras de cada página'},
    verdictNote: 'Porcentaje del procesador que se llevan las apps y etiquetas en cada página.',
    mapNote: 'procesador en cada página',
    mapLegend: {heavy: 'pesada o muy pesada', aBitHeavy: 'algo pesada', light: 'ligera', notLoaded: 'no carga'},
    numberColumns: {score: 'Velocidad', lcp: 'Lo principal', tbt: 'Sin responder', transfer: 'Datos'},
    appsShare: percent => `${percent} del procesador para apps`,
    moreLeftovers: n => `y ${n} más en el informe HTML`,
    saveAsk: '¿Guardar el informe? h = HTML, p = PDF, j = JSON, varios a la vez (hp), Intro = no: ',
    saveInvalid: 'Escribe h, p o j, o varios juntos (hp), o pulsa Intro para no guardar.',
    folderAsk: folder => `Carpeta (Intro = ${folder}): `,
    saveHint: 'No se ha guardado nada. Para guardar el informe, añade --save html,pdf,json (y --out <carpeta>).',
    makingPdf: 'Generando el PDF...',
    badSave: value => `--save admite html, pdf, json o all, separados por comas (has puesto "${value}")`,
    badFailOn: value => `--fail-on admite a-bit-heavy, heavy o very-heavy (has puesto "${value}")`,
    badBudget: value => `--budget admite límites como time=500ms, data=500kb y share=25%, separados por comas, cada uno una vez (has puesto "${value}")`,
    unexpanded: (path, typed, name) =>
      `La carpeta "${path}" aún lleva ${typed}: el terminal no lo ha sustituido. En el Símbolo del sistema (cmd) escribe %${name}%; en PowerShell, $env:${name}.`,
    cannotUse: (path, reason) => `No se puede guardar en "${path}": ${reason}.`,
    outReason: {create: 'no se puede crear la carpeta', notFolder: 'es un archivo, no una carpeta', noWrite: 'no hay permiso para escribir ahí'},
    help: `Uso: gambit <url-de-la-tienda> [opciones]
     gambit <url-de-página> <url-de-página>... [opciones]
     gambit compare <antes.json> <después.json> [--lang en|es] [--json] [--out <carpeta>]

Mide qué apps y etiquetas de terceros ralentizan una tienda Shopify, con
Lighthouse en móvil y en escritorio. Muestra los resultados aquí y luego
pregunta si quieres guardar el informe en HTML, PDF o JSON.

Varias páginas de una tienda (varias direcciones, o --pages) se miden solo
en móvil: añade --desktop para escritorio, o --mobile --desktop para los dos.

Opciones:
  --pages             Mide también una colección y un producto de la tienda
  --theme-store       Comprueba el requisito de velocidad de la Theme Store:
                      media de 60 entre el inicio, una colección y un
                      producto, en móvil y en escritorio
  --app <nombre>      Comprueba el límite de velocidad de Built for Shopify
                      para esta app: puede bajar la puntuación en móvil 10
                      puntos como mucho
  --mobile            Mide solo con el perfil móvil de Lighthouse
  --desktop           Mide solo con el perfil de escritorio de Lighthouse
  --save <formatos>   Guarda sin preguntar: html, pdf, json o all (--save html,pdf)
  --out <carpeta>     Carpeta de los archivos (por defecto, la actual)
  --impact            Vuelve a medir bloqueando cada app y estima la ganancia
  --impact-top <n>    Con --impact, prueba solo las n apps y etiquetas más pesadas
  --runs <n>          Mediciones de Lighthouse por página; el informe usa la
                      mediana (por defecto 1)
  --lang <en|es>      Idioma (por defecto en)
  --json              Escribe el JSON en la salida estándar en vez del resumen
  --fail-on <peso>    Termina con el código 3 si una app o etiqueta pesa esto o
                      más: a-bit-heavy, heavy o very-heavy
  --budget <límites>  Termina con el código 3 si todas las apps y etiquetas
                      juntas pasan de estos límites:
                      time=500ms,data=500kb,share=25%
  --chrome-path <r>   Chrome o Chromium que usar
  -h, --help          Muestra esta ayuda
  -v, --version       Muestra la versión

Códigos de salida: 0 terminado, 1 la medición falló, 2 argumentos no válidos,
3 por encima de los límites (--fail-on o --budget), por debajo de la
puntuación de la Theme Store o por encima del límite de Built for Shopify.

Ejemplos:
  npx @red-king-software/gambit tutienda.com --lang es
  npx @red-king-software/gambit tutienda.com --pages --lang es
  npx @red-king-software/gambit tutienda.com --mobile --save html,pdf --out informes
  npx @red-king-software/gambit tutienda.com --mobile --fail-on heavy --budget time=1s
  npx @red-king-software/gambit tutema.myshopify.com --theme-store --runs 3 --lang es
  npx @red-king-software/gambit tutienda.myshopify.com --app "tu app" --runs 3 --lang es`,
    failed: message => `Gambit no pudo terminar: ${message}`,
  },
};

export function strings(lang: Lang): Strings {
  return lang === 'es' ? es : en;
}

const locale = (lang: Lang) => (lang === 'es' ? 'es-ES' : 'en-US');
/** No-break space, so a number never wraps away from its unit. */
const NBSP = ' ';

/** The good and poor limits of one page number, for one profile or for each one measured. */
function limitText(pages: GlossaryNumbers['pages'], key: 'lcp' | 'tbt', lang: Lang): string {
  const word = (f: FormFactor) => (lang === 'es' ? es : en).profile[f];
  if (pages.length === 1) {
    const l = pages[0]![key];
    return lang === 'es' ? `Bien hasta ${limit(l.good, 'es')}; mal por encima de ${limit(l.poor, 'es')}.` : `Good up to ${limit(l.good, 'en')}; poor above ${limit(l.poor, 'en')}.`;
  }
  const parts = pages.map(p =>
    lang === 'es'
      ? `en ${word(p.formFactor)}, bien hasta ${limit(p[key].good, 'es')} y mal por encima de ${limit(p[key].poor, 'es')}`
      : `on ${word(p.formFactor)}, good up to ${limit(p[key].good, 'en')} and poor above ${limit(p[key].poor, 'en')}`,
  );
  const text = parts.join('; ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** A limit for the glossary: `4 s` rather than `4.0 s`. */
function limit(ms: number, lang: Lang): string {
  return formatMs(ms, lang).replace(/[.,]0(?=\u00a0s$)/, '');
}

export function formatMs(ms: number, lang: Lang): string {
  if (ms >= 1000) return `${(ms / 1000).toLocaleString(locale(lang), {maximumFractionDigits: 1, minimumFractionDigits: 1})}${NBSP}s`;
  return `${Math.round(ms).toLocaleString(locale(lang))}${NBSP}ms`;
}

export function formatKB(bytes: number, lang: Lang): string {
  const kb = bytes / 1024;
  if (kb >= 1024) return `${(kb / 1024).toLocaleString(locale(lang), {maximumFractionDigits: 1, minimumFractionDigits: 1})}${NBSP}MB`;
  return `${Math.round(kb).toLocaleString(locale(lang))}${NBSP}KB`;
}

/** A Lighthouse score or an average of scores: 64, 57.3 (57,3 in Spanish). */
export function formatScore(value: number, lang: Lang): string {
  return value.toLocaleString(locale(lang), {maximumFractionDigits: 1});
}

/** 45 → "45%" in English, "45 %" in Spanish. */
export function formatPercent(value: number, lang: Lang): string {
  return lang === 'es' ? `${Math.round(value)}${NBSP}%` : `${Math.round(value)}%`;
}

export function formatDate(iso: string, lang: Lang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'es' ? 'es-ES' : 'en-GB', {dateStyle: 'long', timeStyle: 'short'});
}
