/**
 * Every visible string, in English (default) and Spanish.
 */
import type {Evidence, Grade, Kind, Leftover, Verdict} from './types.js';

export type Lang = 'en' | 'es';

export interface Strings {
  tagline: string;
  verdict: Record<Verdict, string>;
  verdictLine: Record<Verdict, string>;
  grade: Record<Grade, string>;
  /** Shown under the board for pieces under every threshold. */
  goodMoveKey: string;
  kind: Record<Kind, string>;
  /** Name for non-app owners (theme, page...). */
  ownerName: (kind: Kind, themeName?: string, headless?: boolean) => string;
  evidence: Record<Evidence, string>;
  boardTitle: string;
  boardLegend: string;
  boardSummary: (pieces: number, squares: number) => string;
  squares: (n: number) => string;
  metrics: {score: string; lcp: string; tbt: string; mainThread: string; transfer: string; requests: string; cls: string; fcp: string};
  table: {piece: string; type: string; squares: string; mainThread: string; transfer: string; requests: string; grade: string; impact: string; how: string; urls: string; status: string};
  piecesTitle: string;
  piecesIntro: string;
  otherTitle: string;
  noPieces: string;
  moreUrls: (n: number) => string;
  morePieces: (n: number) => string;
  otherPieces: (n: number) => string;
  leftoversTitle: string;
  leftoversIntro: string;
  noLeftovers: string;
  leftover: Record<Leftover['type'], {title: (l: Leftover, names: string) => string; body: string}>;
  impactTitle: string;
  impactIntro: (runs: number) => string;
  impactNoise: string;
  impactWithinNoise: string;
  impactGain: (ms: string) => string;
  impactNotRun: string;
  impactColumns: {mainThread: string; tbt: string; lcp: string; score: string; transfer: string};
  warnings: Record<string, string>;
  methodTitle: string;
  method: string[];
  thresholdsTitle: string;
  thresholds: (t: {inaccuracy: number; mistake: number; blunder: number; kbI: number; kbM: number; kbB: number; check: number; mate: number}) => string[];
  disclaimer: string;
  madeBy: string;
  reportFor: string;
  mobile: string;
  measured: (date: string, lighthouse: string) => string;
  /** Hero hint: the heaviest app or tag, and why. */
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
    /** Short unit after the number of squares in the terminal list. */
    squaresShort: string;
    /** Last item of the terminal key for the chess marks. */
    noMark: string;
    leftovers: (n: number) => string;
    nothing: string;
    help: string;
    failed: (message: string) => string;
  };
}

const en: Strings = {
  tagline: 'Sacrifice the right app. Win back your speed.',
  verdict: {'good-position': 'Good position', check: 'Check', checkmate: 'Checkmate'},
  verdictLine: {
    'good-position': 'No app or tag takes an unusual share of the work this page does while it loads.',
    check: 'Some apps or tags weigh on this page. They are worth a look.',
    checkmate: 'At least one app or tag is a blunder, or apps and tags take half the board.',
  },
  grade: {blunder: 'Blunder', mistake: 'Mistake', inaccuracy: 'Inaccuracy', good: 'Good move'},
  goodMoveKey: 'No mark: good move, under all of these.',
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
  boardTitle: 'The board',
  boardLegend:
    'Each square is 1/64 of the main-thread time while the page loads on a mobile phone (Lighthouse mobile). Coloured squares are apps and third-party tags; grey ones are the theme, the page itself, Shopify and the browser.',
  boardSummary: (pieces, squares) =>
    pieces === 0
      ? 'No app or tag takes a square.'
      : `${pieces} ${pieces === 1 ? 'app or tag takes' : 'apps and tags take'} ${squares} of 64 squares`,
  squares: n => `${n} ${n === 1 ? 'square' : 'squares'}`,
  metrics: {
    score: 'Performance score',
    lcp: 'Largest Contentful Paint',
    tbt: 'Total Blocking Time',
    mainThread: 'Main-thread time',
    transfer: 'Transferred',
    requests: 'Requests',
    cls: 'Cumulative Layout Shift',
    fcp: 'First Contentful Paint',
  },
  table: {
    piece: 'App or tag',
    type: 'Type',
    squares: 'Squares',
    mainThread: 'Main thread',
    transfer: 'Transferred',
    requests: 'Requests',
    grade: 'Rating',
    impact: 'Without it',
    how: 'How Gambit knows',
    urls: 'Files and requests',
    status: 'Status',
  },
  piecesTitle: 'Apps and tags',
  piecesIntro: 'Heaviest first. Open a row to see its files, its requests and how Gambit attributed them.',
  otherTitle: 'The rest of the page',
  noPieces: 'Gambit found no apps or third-party tags on this page.',
  moreUrls: n => `and ${n} more`,
  morePieces: n => `Show ${n} lighter apps and tags`,
  otherPieces: n => `${n} other apps and tags`,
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
  impactTitle: 'What you would win',
  impactIntro: runs =>
    `Gambit loaded the page again with each piece blocked (${runs} ${runs === 1 ? 'run' : 'runs'} each) and compared medians. These are estimates.`,
  impactNoise:
    'Lighthouse results change from run to run, even on the same page. Gains marked "within noise" are smaller than that variation. Use --runs 3 or more for steadier estimates.',
  impactWithinNoise: 'within noise',
  impactGain: ms => `${ms} less main-thread time`,
  impactNotRun: 'Run with --impact to estimate what you would win without each app.',
  impactColumns: {mainThread: 'Main thread', tbt: 'TBT', lcp: 'LCP', score: 'Score', transfer: 'Transferred'},
  warnings: {
    'not-shopify': 'This page does not look like a Shopify store. Gambit can still group third-party code, but it cannot recognise apps.',
    headless:
      'This looks like a headless Shopify storefront (Hydrogen or similar): there is no Liquid theme or app blocks in the HTML, so apps can only be recognised by their domains.',
    'no-html': 'Lighthouse did not return the HTML of the page, so app blocks and ScriptTags could not be read.',
  },
  methodTitle: 'How Gambit measures',
  method: [
    'Gambit loads the page once with Lighthouse in its mobile profile (simulated mid-range phone and slow 4G) and reads every request and the main-thread work recorded in the trace.',
    'Each request is attributed to its source: app blocks and app embeds in the HTML, theme app extensions (cdn.shopify.com/extensions), web pixels, legacy ScriptTags, app proxies, the theme (/cdn/shop/t/), Shopify, and known vendors from the open third-party-web dataset. A request from an unknown domain belongs to the app whose script loaded it, or otherwise to a tag named after that domain.',
    'Main-thread time is the Lighthouse mobile figure: what the browser spent parsing and running code, styling and laying out, multiplied by the simulated 4x slower CPU. Inline scripts inside an app block count for that app.',
    'Web pixels run in sandboxes (workers or isolated iframes), so they use little main-thread time on the page; their requests still count.',
  ],
  thresholdsTitle: 'Thresholds',
  thresholds: t => [
    `?? Blunder: ${t.blunder} ms of main thread or more, or ${t.kbB} KB transferred or more.`,
    `? Mistake: from ${t.mistake} ms, or from ${t.kbM} KB.`,
    `?! Inaccuracy: from ${t.inaccuracy} ms, or from ${t.kbI} KB.`,
    `Check: any mistake, or apps and tags take ${t.check} squares or more. Checkmate: any blunder, or ${t.mate} squares or more.`,
  ],
  disclaimer:
    'Shopify is a trademark of Shopify Inc. Gambit is an independent open-source project and is not affiliated with, endorsed by or sponsored by Shopify Inc. App names come from the store HTML and may not match their App Store listing.',
  madeBy: 'Gambit is open source (MIT) by Red King Software.',
  reportFor: 'Report for',
  mobile: 'mobile',
  measured: (date, lighthouse) => `Measured ${date} with Lighthouse ${lighthouse}`,
  startWith: (name, amount) => `Start with ${name}: ${amount} on its own.`,
  amountTime: value => `${value} of main-thread time`,
  amountBytes: value => `${value} transferred`,
  names: {
    appPixel: id => `App pixel ${id}`,
    customPixel: id => `Custom pixel ${id}`,
    appExtension: id => `App extension ${id}`,
    appProxy: path => `App proxy ${path}`,
  },
  cli: {
    loading: url => `Analysing ${url}`,
    baseline: (run, of) => (of > 1 ? `Loading the store with Lighthouse (run ${run} of ${of})...` : 'Loading the store with Lighthouse...'),
    analysed: 'Attributing requests and main-thread time...',
    impactPlan: (pieces, runs, minutes) =>
      `Impact: blocking ${pieces} ${pieces === 1 ? 'piece' : 'pieces'} one by one (${runs} Lighthouse runs, about ${minutes} min). Use --impact-top to test fewer.`,
    impact: (name, index, of, run, runs) => `  [${index}/${of}] without ${name}${runs > 1 ? ` (run ${run} of ${runs})` : ''}`,
    saved: path => `Saved ${path}`,
    topPieces: 'Heaviest apps and tags',
    squaresShort: 'sq',
    noMark: 'No mark: good move',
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
  tagline: 'Sacrifica la app adecuada. Recupera tu velocidad.',
  verdict: {'good-position': 'Buena posición', check: 'Jaque', checkmate: 'Jaque mate'},
  verdictLine: {
    'good-position': 'Ninguna app ni etiqueta se lleva una parte fuera de lo normal del trabajo que hace la página al cargar.',
    check: 'Algunas apps o etiquetas pesan en esta página. Merece la pena revisarlas.',
    checkmate: 'Al menos una app o etiqueta es un error grave, o las apps y etiquetas ocupan medio tablero.',
  },
  grade: {blunder: 'Error grave', mistake: 'Error', inaccuracy: 'Imprecisión', good: 'Buena jugada'},
  goodMoveKey: 'Sin marca: buena jugada, por debajo de todo esto.',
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
  boardTitle: 'El tablero',
  boardLegend:
    'Cada casilla es 1/64 del tiempo de hilo principal mientras la página carga en un móvil (perfil móvil de Lighthouse). Las casillas de color son apps y etiquetas de terceros; las grises, el tema, la propia página, Shopify y el navegador.',
  boardSummary: (pieces, squares) =>
    pieces === 0
      ? 'Ninguna app ni etiqueta ocupa casillas.'
      : `${pieces} ${pieces === 1 ? 'app o etiqueta ocupa' : 'apps y etiquetas ocupan'} ${squares} de 64 casillas`,
  squares: n => `${n} ${n === 1 ? 'casilla' : 'casillas'}`,
  metrics: {
    score: 'Puntuación de rendimiento',
    lcp: 'Largest Contentful Paint',
    tbt: 'Total Blocking Time',
    mainThread: 'Tiempo de hilo principal',
    transfer: 'Transferido',
    requests: 'Peticiones',
    cls: 'Cumulative Layout Shift',
    fcp: 'First Contentful Paint',
  },
  table: {
    piece: 'App o etiqueta',
    type: 'Tipo',
    squares: 'Casillas',
    mainThread: 'Hilo principal',
    transfer: 'Transferido',
    requests: 'Peticiones',
    grade: 'Valoración',
    impact: 'Sin ella',
    how: 'Cómo lo sabe Gambit',
    urls: 'Archivos y peticiones',
    status: 'Estado',
  },
  piecesTitle: 'Apps y etiquetas',
  piecesIntro: 'De más a menos pesada. Abre una fila para ver sus archivos, sus peticiones y cómo las atribuyó Gambit.',
  otherTitle: 'El resto de la página',
  noPieces: 'Gambit no encontró apps ni etiquetas de terceros en esta página.',
  moreUrls: n => `y ${n} más`,
  morePieces: n => `Ver otras ${n} apps y etiquetas más ligeras`,
  otherPieces: n => `Otras ${n} apps y etiquetas`,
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
    `Gambit volvió a cargar la página bloqueando cada pieza (${runs} ${runs === 1 ? 'medición' : 'mediciones'} por pieza) y comparó medianas. Son estimaciones.`,
  impactNoise:
    'Los resultados de Lighthouse cambian de una medición a otra, incluso en la misma página. Las ganancias marcadas "dentro del ruido" son menores que esa variación. Usa --runs 3 o más para estimaciones más estables.',
  impactWithinNoise: 'dentro del ruido',
  impactGain: ms => `${ms} menos de hilo principal`,
  impactNotRun: 'Ejecuta con --impact para estimar lo que ganarías sin cada app.',
  impactColumns: {mainThread: 'Hilo principal', tbt: 'TBT', lcp: 'LCP', score: 'Puntuación', transfer: 'Transferido'},
  warnings: {
    'not-shopify': 'Esta página no parece una tienda Shopify. Gambit puede agrupar el código de terceros, pero no reconocer apps.',
    headless:
      'Parece una tienda Shopify headless (Hydrogen o similar): el HTML no tiene tema Liquid ni bloques de app, así que las apps solo se reconocen por su dominio.',
    'no-html': 'Lighthouse no devolvió el HTML de la página, así que no se pudieron leer los bloques de app ni los ScriptTag.',
  },
  methodTitle: 'Cómo mide Gambit',
  method: [
    'Gambit carga la página una vez con Lighthouse en su perfil móvil (un móvil de gama media simulado y 4G lenta) y lee todas las peticiones y el trabajo del hilo principal que registra la traza.',
    'Cada petición se atribuye a su origen: bloques de app y app embeds del HTML, extensiones de tema (cdn.shopify.com/extensions), píxeles web, ScriptTag antiguos, proxies de app, el tema (/cdn/shop/t/), Shopify y proveedores conocidos del conjunto abierto third-party-web. Una petición a un dominio desconocido es de la app cuyo script la cargó o, si no, de una etiqueta con el nombre de ese dominio.',
    'El tiempo de hilo principal es la cifra móvil de Lighthouse: lo que el navegador dedicó a analizar y ejecutar código, aplicar estilos y maquetar, multiplicado por la CPU 4 veces más lenta que simula. Los scripts en línea dentro de un bloque de app cuentan para esa app.',
    'Los píxeles web se ejecutan aislados (workers o iframes aparte), así que apenas usan el hilo principal de la página; sus peticiones sí cuentan.',
  ],
  thresholdsTitle: 'Umbrales',
  thresholds: t => [
    `?? Error grave: ${t.blunder} ms de hilo principal o más, o ${t.kbB} KB transferidos o más.`,
    `? Error: desde ${t.mistake} ms, o desde ${t.kbM} KB.`,
    `?! Imprecisión: desde ${t.inaccuracy} ms, o desde ${t.kbI} KB.`,
    `Jaque: algún error, o apps y etiquetas ocupan ${t.check} casillas o más. Jaque mate: algún error grave, o ${t.mate} casillas o más.`,
  ],
  disclaimer:
    'Shopify es una marca registrada de Shopify Inc. Gambit es un proyecto de código abierto independiente, sin relación con Shopify Inc. ni respaldado o patrocinado por ella. Los nombres de las apps salen del HTML de la tienda y pueden no coincidir con su ficha en la App Store.',
  madeBy: 'Gambit es código abierto (MIT) de Red King Software.',
  reportFor: 'Informe de',
  mobile: 'móvil',
  measured: (date, lighthouse) => `Medido el ${date} con Lighthouse ${lighthouse}`,
  startWith: (name, amount) => `Empieza por ${name}: ${amount} por sí sola.`,
  amountTime: value => `${value} de hilo principal`,
  amountBytes: value => `${value} transferidos`,
  names: {
    appPixel: id => `Píxel de app ${id}`,
    customPixel: id => `Píxel personalizado ${id}`,
    appExtension: id => `Extensión de app ${id}`,
    appProxy: path => `Proxy de app ${path}`,
  },
  cli: {
    loading: url => `Analizando ${url}`,
    baseline: (run, of) => (of > 1 ? `Cargando la tienda con Lighthouse (medición ${run} de ${of})...` : 'Cargando la tienda con Lighthouse...'),
    analysed: 'Atribuyendo peticiones y tiempo de hilo principal...',
    impactPlan: (pieces, runs, minutes) =>
      `Impacto: bloqueando ${pieces} ${pieces === 1 ? 'pieza' : 'piezas'} de una en una (${runs} mediciones de Lighthouse, unos ${minutes} min). Usa --impact-top para probar menos.`,
    impact: (name, index, of, run, runs) => `  [${index}/${of}] sin ${name}${runs > 1 ? ` (medición ${run} de ${runs})` : ''}`,
    saved: path => `Guardado ${path}`,
    topPieces: 'Apps y etiquetas más pesadas',
    squaresShort: 'cas.',
    noMark: 'Sin marca: buena jugada',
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

export function formatMs(ms: number, lang: Lang): string {
  if (ms >= 1000) return `${(ms / 1000).toLocaleString(lang === 'es' ? 'es-ES' : 'en-US', {maximumFractionDigits: 1, minimumFractionDigits: 1})} s`;
  return `${Math.round(ms).toLocaleString(lang === 'es' ? 'es-ES' : 'en-US')} ms`;
}

export function formatKB(bytes: number, lang: Lang): string {
  const kb = bytes / 1024;
  if (kb >= 1024) return `${(kb / 1024).toLocaleString(lang === 'es' ? 'es-ES' : 'en-US', {maximumFractionDigits: 1, minimumFractionDigits: 1})} MB`;
  return `${Math.round(kb).toLocaleString(lang === 'es' ? 'es-ES' : 'en-US')} KB`;
}

export function formatDate(iso: string, lang: Lang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'es' ? 'es-ES' : 'en-GB', {dateStyle: 'long', timeStyle: 'short'});
}
