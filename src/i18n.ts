/**
 * Every visible string, in English (default) and Spanish.
 *
 * Plain language first: the report is read by store owners, not by performance engineers.
 * Technical names (LCP, TBT, main thread) only appear next to a plain label or in the glossary.
 */
import type {Evidence, Grade, Kind, Leftover, Verdict} from './types.js';

export type Lang = 'en' | 'es';

/** How a page-level number compares with Lighthouse's own scoring. */
export type Rating = 'good' | 'average' | 'poor';

/** Numbers the glossary quotes, so the text always matches the code. */
export interface GlossaryNumbers {
  /** Weight thresholds for one app or tag: main-thread ms and transferred KB. */
  ms: {inaccuracy: number; mistake: number; blunder: number};
  kb: {inaccuracy: number; mistake: number; blunder: number};
  /** Share of processor time taken by all apps and tags together, in percent. */
  share: {check: number; checkmate: number};
}

export interface Strings {
  tagline: string;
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
  shareIntro: (total: string) => string;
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
  method: string[];
  disclaimer: string;
  madeBy: (version: string) => string;
  reportFor: string;
  skipLink: string;
  mobile: string;
  measured: (date: string, lighthouse: string) => string;
  /** Summary hint: the heaviest app or tag, and why. */
  startWith: (name: string, amount: string) => string;
  amountTime: (value: string) => string;
  amountBytes: (value: string) => string;
  /** Names Gambit makes up when the page gives none. */
  names: {appPixel: (id: string) => string; customPixel: (id: string) => string; appExtension: (id: string) => string; appProxy: (path: string) => string};
  // Terminal
  cli: {
    loading: (url: string) => string;
    baseline: (run: number, of: number) => string;
    analysed: string;
    impactPlan: (pieces: number, runs: number, minutes: number) => string;
    impact: (name: string, index: number, of: number, run: number, runs: number) => string;
    saved: (path: string) => string;
    topPieces: string;
    columns: {weight: string; piece: string; time: string; data: string; impact: string};
    leftovers: (n: number) => string;
    nothing: string;
    help: string;
    failed: (message: string) => string;
  };
}

const en: Strings = {
  tagline: 'Find out which apps slow down your Shopify store.',
  verdict: {'good-position': 'Apps are light', check: 'Apps are heavy', checkmate: 'Apps are too heavy'},
  verdictLine: {
    'good-position': 'No app or tag is heavy, and together they take less than a quarter of the processor time.',
    check: 'At least one app or tag is heavy, or together they take a quarter of the processor time or more.',
    checkmate: 'At least one app or tag is very heavy, or together they take half of the processor time or more.',
  },
  grade: {blunder: 'Very heavy', mistake: 'Heavy', inaccuracy: 'A bit heavy', good: 'Light'},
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
  },
  shareSummary: (pieces, percent) =>
    pieces === 0
      ? 'No app or tag uses processor time while the page loads.'
      : `${pieces} ${pieces === 1 ? 'app or tag takes' : 'apps and tags take'} ${percent} of the processor time while the page loads.`,
  shareTitle: 'Who takes the time?',
  shareIntro: total => `Processor time on a mid-range phone while the page loads: ${total} in all.`,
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
      text: 'How long the largest thing on the screen takes to appear, usually the main image or headline. Good up to 2.5 s; poor above 4 s.',
    },
    {
      term: 'Time the page cannot respond (TBT)',
      text: 'How long, in total, the page is too busy running code to react if you tap something. Good up to 200 ms; poor above 600 ms.',
    },
    {
      term: 'Processor time',
      text: 'What the phone spends running code, applying styles and drawing the page while it loads. Lighthouse calls it main-thread work. It is the time Gambit shares out between apps, tags, the theme, the page and Shopify.',
    },
    {term: 'Data downloaded', text: 'The compressed size of every file the page downloads.'},
    {term: 'Requests', text: 'How many files and calls the page makes: scripts, images, styles, data...'},
    {
      term: 'Weight of an app or tag',
      text: `Very heavy: ${n.ms.blunder} ms of processor time or ${n.kb.blunder} KB of data, or more. Heavy: from ${n.ms.mistake} ms or ${n.kb.mistake} KB. A bit heavy: from ${n.ms.inaccuracy} ms or ${n.kb.inaccuracy} KB. Light: under all of these. Gambit uses whichever is worse.`,
    },
    {
      term: 'Verdict',
      text: `“Too heavy” when any app or tag is very heavy, or when together they take ${n.share.checkmate}% of the processor time or more. “Heavy” when any is heavy, or they take ${n.share.check}% or more. “Light” otherwise.`,
    },
    {
      term: 'If you remove it',
      text: 'With --impact, Gambit loads the page again with that app or tag blocked and measures the difference. Nothing changes in the store.',
    },
  ],
  methodTitle: 'How Gambit measures',
  method: [
    'Gambit loads the page once with Lighthouse in its mobile profile (a simulated mid-range phone on slow 4G) and reads every request and the processor work recorded in the trace.',
    'Each request is attributed to its source: app blocks and app embeds in the HTML, theme app extensions (cdn.shopify.com/extensions), web pixels, legacy ScriptTags, app proxies, the theme (/cdn/shop/t/), Shopify, and known vendors from the open third-party-web dataset. A request from an unknown domain belongs to the app whose script loaded it, or otherwise to a tag named after that domain.',
    'Processor time is the Lighthouse mobile figure for main-thread work, multiplied by the simulated 4x slower processor. Inline scripts inside an app block count for that app.',
    'Web pixels run in sandboxes (workers or isolated iframes), so they use little processor time on the page; their requests still count.',
  ],
  disclaimer:
    'Shopify is a trademark of Shopify Inc. Gambit is an independent open-source project and is not affiliated with, endorsed by or sponsored by Shopify Inc. App names come from the store HTML and may not match their App Store listing.',
  madeBy: version => `Gambit ${version} is open source (MIT), made by Red King Software:`,
  reportFor: 'Speed report for',
  skipLink: 'Skip to the report',
  mobile: 'mobile',
  measured: (date, lighthouse) => `Measured ${date} on a simulated phone with Lighthouse ${lighthouse}`,
  startWith: (name, amount) => `Start with ${name}: ${amount} on its own.`,
  amountTime: value => `${value} of processor time`,
  amountBytes: value => `${value} downloaded`,
  names: {
    appPixel: id => `App pixel ${id}`,
    customPixel: id => `Custom pixel ${id}`,
    appExtension: id => `App extension ${id}`,
    appProxy: path => `App proxy ${path}`,
  },
  cli: {
    loading: url => `Analysing ${url}`,
    baseline: (run, of) => (of > 1 ? `Loading the store with Lighthouse (run ${run} of ${of})...` : 'Loading the store with Lighthouse...'),
    analysed: 'Attributing requests and processor time...',
    impactPlan: (pieces, runs, minutes) =>
      `Impact: blocking ${pieces} ${pieces === 1 ? 'app or tag' : 'apps and tags'} one by one (${runs} Lighthouse runs, about ${minutes} min). Use --impact-top to test fewer.`,
    impact: (name, index, of, run, runs) => `  [${index}/${of}] without ${name}${runs > 1 ? ` (run ${run} of ${runs})` : ''}`,
    saved: path => `Saved ${path}`,
    topPieces: 'Heaviest apps and tags',
    columns: {weight: 'Weight', piece: 'App or tag', time: 'Time', data: 'Data', impact: 'Without it'},
    leftovers: n => `${n} possible ${n === 1 ? 'leftover' : 'leftovers'} (see the report)`,
    nothing: 'none',
    help: `Usage: gambit <store-url> [options]

Measures which apps and third-party tags slow down a Shopify store, using Lighthouse (mobile).

Options:
  --impact            Measure again with each app blocked and estimate the gain
  --impact-top <n>    With --impact, only test the n heaviest apps and tags
  --runs <n>          Lighthouse runs per measurement with --impact (default 1)
  --lang <en|es>      Report language (default en)
  --out <dir>         Folder for the reports (default: current folder)
  --json              Print the JSON report to stdout instead of the summary
  --no-html           Do not write the HTML report
  --chrome-path <p>   Chrome or Chromium to use
  -h, --help          Show this help
  -v, --version       Show the version

Example:
  npx @red-king-software/gambit yourstore.com --impact --lang es`,
    failed: message => `Gambit could not finish: ${message}`,
  },
};

const es: Strings = {
  tagline: 'Descubre qué apps hacen lenta tu tienda Shopify.',
  verdict: {'good-position': 'Las apps pesan poco', check: 'Las apps pesan bastante', checkmate: 'Las apps pesan demasiado'},
  verdictLine: {
    'good-position': 'Ninguna app ni etiqueta es pesada y entre todas se llevan menos de una cuarta parte del tiempo de procesador.',
    check: 'Al menos una app o etiqueta es pesada, o entre todas se llevan una cuarta parte del tiempo de procesador o más.',
    checkmate: 'Al menos una app o etiqueta es muy pesada, o entre todas se llevan la mitad del tiempo de procesador o más.',
  },
  grade: {blunder: 'Muy pesada', mistake: 'Pesada', inaccuracy: 'Algo pesada', good: 'Ligera'},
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
  },
  shareSummary: (pieces, percent) =>
    pieces === 0
      ? 'Ninguna app ni etiqueta usa tiempo de procesador mientras carga la página.'
      : `${pieces} ${pieces === 1 ? 'app o etiqueta se lleva' : 'apps y etiquetas se llevan'} el ${percent} del tiempo de procesador mientras carga la página.`,
  shareTitle: '¿Quién se lleva el tiempo?',
  shareIntro: total => `Tiempo de procesador de un móvil de gama media mientras carga la página: ${total} en total.`,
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
      text: 'Lo que tarda en aparecer lo más grande de la pantalla, normalmente la imagen o el titular principal. Bien hasta 2,5 s; mal por encima de 4 s.',
    },
    {
      term: 'Tiempo sin responder (TBT)',
      text: 'Cuánto tiempo, en total, la página está tan ocupada ejecutando código que no reaccionaría si tocaras algo. Bien hasta 200 ms; mal por encima de 600 ms.',
    },
    {
      term: 'Tiempo de procesador',
      text: 'Lo que el móvil dedica a ejecutar código, aplicar estilos y dibujar la página mientras carga. Lighthouse lo llama trabajo del hilo principal. Es el tiempo que Gambit reparte entre apps, etiquetas, el tema, la página y Shopify.',
    },
    {term: 'Datos descargados', text: 'Lo que pesan, comprimidos, todos los archivos que descarga la página.'},
    {term: 'Peticiones', text: 'Cuántos archivos y llamadas hace la página: scripts, imágenes, estilos, datos...'},
    {
      term: 'Peso de una app o etiqueta',
      text: `Muy pesada: ${n.ms.blunder} ms de procesador o ${n.kb.blunder} KB de datos, o más. Pesada: desde ${n.ms.mistake} ms o ${n.kb.mistake} KB. Algo pesada: desde ${n.ms.inaccuracy} ms o ${n.kb.inaccuracy} KB. Ligera: por debajo de todo esto. Gambit usa lo que sea peor.`,
    },
    {
      term: 'Veredicto',
      text: `«Pesan demasiado» si alguna app o etiqueta es muy pesada, o si entre todas se llevan el ${n.share.checkmate} % del tiempo de procesador o más. «Pesan bastante» si alguna es pesada, o si se llevan el ${n.share.check} % o más. «Pesan poco» en los demás casos.`,
    },
    {
      term: 'Si la quitas',
      text: 'Con --impact, Gambit vuelve a cargar la página bloqueando esa app o etiqueta y mide la diferencia. En la tienda no cambia nada.',
    },
  ],
  methodTitle: 'Cómo mide Gambit',
  method: [
    'Gambit carga la página una vez con Lighthouse en su perfil móvil (un móvil de gama media simulado con 4G lenta) y lee todas las peticiones y el trabajo del procesador que registra la traza.',
    'Cada petición se atribuye a su origen: bloques de app y app embeds del HTML, extensiones de tema (cdn.shopify.com/extensions), píxeles web, ScriptTag antiguos, proxies de app, el tema (/cdn/shop/t/), Shopify y proveedores conocidos del conjunto abierto third-party-web. Una petición a un dominio desconocido es de la app cuyo script la cargó o, si no, de una etiqueta con el nombre de ese dominio.',
    'El tiempo de procesador es la cifra móvil de Lighthouse para el trabajo del hilo principal, multiplicada por el procesador 4 veces más lento que simula. Los scripts en línea dentro de un bloque de app cuentan para esa app.',
    'Los píxeles web se ejecutan aislados (workers o iframes aparte), así que apenas usan tiempo de procesador en la página; sus peticiones sí cuentan.',
  ],
  disclaimer:
    'Shopify es una marca registrada de Shopify Inc. Gambit es un proyecto de código abierto independiente, sin relación con Shopify Inc. ni respaldado o patrocinado por ella. Los nombres de las apps salen del HTML de la tienda y pueden no coincidir con su ficha en la App Store.',
  madeBy: version => `Gambit ${version} es código abierto (MIT), hecho por Red King Software:`,
  reportFor: 'Informe de velocidad de',
  skipLink: 'Saltar al informe',
  mobile: 'móvil',
  measured: (date, lighthouse) => `Medido el ${date} en un móvil simulado con Lighthouse ${lighthouse}`,
  startWith: (name, amount) => `Empieza por ${name}: ${amount} por sí sola.`,
  amountTime: value => `${value} de procesador`,
  amountBytes: value => `${value} descargados`,
  names: {
    appPixel: id => `Píxel de app ${id}`,
    customPixel: id => `Píxel personalizado ${id}`,
    appExtension: id => `Extensión de app ${id}`,
    appProxy: path => `Proxy de app ${path}`,
  },
  cli: {
    loading: url => `Analizando ${url}`,
    baseline: (run, of) => (of > 1 ? `Cargando la tienda con Lighthouse (medición ${run} de ${of})...` : 'Cargando la tienda con Lighthouse...'),
    analysed: 'Atribuyendo peticiones y tiempo de procesador...',
    impactPlan: (pieces, runs, minutes) =>
      `Impacto: bloqueando ${pieces} ${pieces === 1 ? 'app o etiqueta' : 'apps y etiquetas'} de una en una (${runs} mediciones de Lighthouse, unos ${minutes} min). Usa --impact-top para probar menos.`,
    impact: (name, index, of, run, runs) => `  [${index}/${of}] sin ${name}${runs > 1 ? ` (medición ${run} de ${runs})` : ''}`,
    saved: path => `Guardado ${path}`,
    topPieces: 'Apps y etiquetas más pesadas',
    columns: {weight: 'Peso', piece: 'App o etiqueta', time: 'Tiempo', data: 'Datos', impact: 'Sin ella'},
    leftovers: n => `${n} ${n === 1 ? 'posible resto' : 'posibles restos'} (mira el informe)`,
    nothing: 'ninguna',
    help: `Uso: gambit <url-de-la-tienda> [opciones]

Mide qué apps y etiquetas de terceros ralentizan una tienda Shopify, con Lighthouse (móvil).

Opciones:
  --impact            Vuelve a medir bloqueando cada app y estima la ganancia
  --impact-top <n>    Con --impact, prueba solo las n apps y etiquetas más pesadas
  --runs <n>          Mediciones de Lighthouse por prueba con --impact (por defecto 1)
  --lang <en|es>      Idioma del informe (por defecto en)
  --out <carpeta>     Carpeta de los informes (por defecto, la actual)
  --json              Escribe el JSON en la salida estándar en vez del resumen
  --no-html           No genera el informe HTML
  --chrome-path <r>   Chrome o Chromium que usar
  -h, --help          Muestra esta ayuda
  -v, --version       Muestra la versión

Ejemplo:
  npx @red-king-software/gambit tutienda.com --impact --lang es`,
    failed: message => `Gambit no pudo terminar: ${message}`,
  },
};

export function strings(lang: Lang): Strings {
  return lang === 'es' ? es : en;
}

const locale = (lang: Lang) => (lang === 'es' ? 'es-ES' : 'en-US');
/** No-break space, so a number never wraps away from its unit. */
const NBSP = ' ';

export function formatMs(ms: number, lang: Lang): string {
  if (ms >= 1000) return `${(ms / 1000).toLocaleString(locale(lang), {maximumFractionDigits: 1, minimumFractionDigits: 1})}${NBSP}s`;
  return `${Math.round(ms).toLocaleString(locale(lang))}${NBSP}ms`;
}

export function formatKB(bytes: number, lang: Lang): string {
  const kb = bytes / 1024;
  if (kb >= 1024) return `${(kb / 1024).toLocaleString(locale(lang), {maximumFractionDigits: 1, minimumFractionDigits: 1})}${NBSP}MB`;
  return `${Math.round(kb).toLocaleString(locale(lang))}${NBSP}KB`;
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
