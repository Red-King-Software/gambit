export const SITE = {
  name: 'Gambit',
  origin: 'https://red-king-software.github.io',
  repo: 'https://github.com/Red-King-Software/gambit',
  npm: 'https://www.npmjs.com/package/@red-king-software/gambit',
  org: 'https://github.com/Red-King-Software',
  docs: 'https://github.com/Red-King-Software/gambit/blob/main/docs',
  /** The token of the Google Search Console HTML tag. Keep it: removing it ends the verification. */
  googleVerification: '-QRLN-mupo_MwriX1dUcPiA21z08f6YtEF1qwi89_5Q',
};

export type Lang = 'en' | 'es';

/** The same page in each language: the language switch and `hreflang` come from here. */
export const PAGES = {
  home: {en: '/', es: '/es/'},
  guide: {en: '/guides/find-slow-shopify-apps/', es: '/es/guias/que-app-ralentiza-tu-tienda-shopify/'},
  theme: {
    en: '/guides/check-theme-store-speed-requirement/',
    es: '/es/guias/requisito-de-velocidad-de-la-theme-store/',
  },
  app: {
    en: '/guides/test-app-built-for-shopify-performance/',
    es: '/es/guias/requisito-de-rendimiento-built-for-shopify/',
  },
  method: {en: '/how-it-works/', es: '/es/como-funciona/'},
} as const;

export type PageKey = keyof typeof PAGES;

/** `/guides/x/` → `/gambit/guides/x/` */
export const href = (path: string) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`;

/** `/guides/x/` → `https://red-king-software.github.io/gambit/guides/x/` */
export const absolute = (path: string) => `${SITE.origin}${href(path)}`;

export const NAV = {
  en: {
    guide: 'Guide',
    theme: 'Theme Store speed',
    app: 'Built for Shopify speed',
    method: 'How it works',
    other: 'Español',
    skip: 'Skip to content',
    menu: 'Main',
  },
  es: {
    guide: 'Guía',
    theme: 'Velocidad para la Theme Store',
    app: 'Velocidad para Built for Shopify',
    method: 'Cómo funciona',
    other: 'English',
    skip: 'Saltar al contenido',
    menu: 'Principal',
  },
} as const;

export const FOOTER = {
  en: {
    about: 'Gambit is open source under the MIT license, made by Red King Software.',
    trademark:
      'Shopify is a trademark of Shopify Inc. Gambit is an independent project, not affiliated with or endorsed by Shopify. Lighthouse is a Google project.',
    issues: 'Report a problem',
  },
  es: {
    about: 'Gambit es código abierto con licencia MIT, hecho por Red King Software.',
    trademark:
      'Shopify es una marca de Shopify Inc. Gambit es un proyecto independiente, sin relación con Shopify ni respaldo suyo. Lighthouse es un proyecto de Google.',
    issues: 'Avisar de un problema',
  },
} as const;

/** The day each page went up, for `datePublished` and the "Published" line. */
export const PUBLISHED: Record<PageKey, string> = {
  home: '2026-12-05',
  guide: '2026-12-05',
  theme: '2026-12-20',
  app: '2026-12-20',
  method: '2026-12-05',
};

/**
 * The day each page last changed in what it says, for `dateModified`, the "Updated" line and the
 * sitemap. Move it when you change a page's text, not for a fix that readers would not notice.
 */
export const MODIFIED: Record<PageKey, string> = {
  home: '2026-12-20',
  guide: '2026-12-20',
  theme: '2026-12-20',
  app: '2026-12-20',
  method: '2026-12-20',
};

/** `2026-12-05` → `5 December 2026` or `5 de diciembre de 2026`. */
export const longDate = (day: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));

export const ORGANIZATION = {
  '@type': 'Organization',
  name: 'Red King Software',
  url: SITE.org,
} as const;
