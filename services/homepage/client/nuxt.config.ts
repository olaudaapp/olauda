import tailwindcss from '@tailwindcss/vite';
import { STORE_LISTINGS } from './app/utils/appStores';
import { HELP_ARTICLES, HELP_PATHS, helpRouteName, type HelpLocale } from './app/utils/help';

const LOCALES = Object.keys(HELP_PATHS) as HelpLocale[];

const AI_ASSISTANTS_SLUGS: Record<HelpLocale, string> = {
  en: 'ai-assistants',
  de: 'ki-assistenten',
  es: 'asistentes-de-ia',
  fr: 'assistants-ia',
  tr: 'yapay-zeka-asistanlari',
};

const helpPaths = (slugs: Record<HelpLocale, string>) =>
  Object.fromEntries(
    LOCALES.map((locale) => [locale, `${HELP_PATHS[locale]}/${slugs[locale]}`]),
  ) as Record<HelpLocale, string>;

/** The help used to be at /docs; links to the AI assistants page there are already out. */
const formerHelpRedirects = Object.fromEntries(
  LOCALES.flatMap((locale) => {
    const prefix = locale === 'en' ? '' : `/${locale}`;
    const slug = AI_ASSISTANTS_SLUGS[locale];
    const help = `${prefix}${HELP_PATHS[locale]}`;
    return [
      [`${prefix}/docs`, { redirect: { to: help, statusCode: 301 as const } }],
      [`${prefix}/docs/${slug}`, { redirect: { to: `${help}/${slug}`, statusCode: 301 as const } }],
    ];
  }),
);

export default defineNuxtConfig({
  compatibilityDate: '2026-04-05',
  devtools: { enabled: false },
  ssr: true,

  modules: ['@vueuse/nuxt', '@nuxtjs/sitemap', '@nuxtjs/i18n'],

  vite: {
    plugins: [tailwindcss()],
  },

  css: ['~/assets/css/main.css'],

  hooks: {
    // Every help article gets the help's layout, so no page has to name it.
    'pages:extend'(pages) {
      for (const page of pages) {
        if (page.name?.startsWith('help-')) page.meta = { ...page.meta, layout: 'help' };
      }
    },
  },

  site: {
    url: 'https://olauda.com',
    name: 'Olauda',
  },

  i18n: {
    lazy: true,
    langDir: '../locales',
    defaultLocale: 'en',
    baseUrl: 'https://olauda.com',
    locales: [
      {
        code: 'en',
        language: 'en-US',
        name: 'English',
        files: ['en.json', 'legal.en.json', 'help.en.json'],
      },
      {
        code: 'de',
        language: 'de-DE',
        name: 'Deutsch',
        files: ['de.json', 'legal.de.json', 'help.de.json'],
      },
      {
        code: 'es',
        language: 'es-PE',
        name: 'Español',
        files: ['es.json', 'legal.es.json', 'help.es.json'],
      },
      {
        code: 'fr',
        language: 'fr-FR',
        name: 'Français',
        files: ['fr.json', 'legal.fr.json', 'help.fr.json'],
      },
      {
        code: 'tr',
        language: 'tr-TR',
        name: 'Türkçe',
        files: ['tr.json', 'legal.tr.json', 'help.tr.json'],
      },
    ],
    strategy: 'prefix_except_default',
    vueI18n: '../i18n.config.ts',
    customRoutes: 'config',
    pages: {
      index: {
        en: '/',
        de: '/',
        es: '/',
        fr: '/',
        tr: '/',
      },
      features: {
        en: '/features',
        de: '/funktionen',
        es: '/funciones',
        fr: '/fonctionnalites',
        tr: '/ozellikler',
      },
      about: {
        en: '/about',
        de: '/uber-uns',
        es: '/acerca-de',
        fr: '/a-propos',
        tr: '/hakkinda',
      },
      contact: {
        en: '/contact',
        de: '/kontakt',
        es: '/contacto',
        fr: '/contact',
        tr: '/iletisim',
      },
      help: HELP_PATHS,
      'help-ai-assistants': helpPaths(AI_ASSISTANTS_SLUGS),
      ...Object.fromEntries(
        HELP_ARTICLES.flatMap(({ id, slugs }) =>
          slugs ? [[helpRouteName(id), helpPaths(slugs)]] : [],
        ),
      ),
      'legal-imprint': {
        en: '/legal/imprint',
        de: '/legal/impressum',
        es: '/legal/aviso-legal',
        fr: '/legal/mentions-legales',
        tr: '/legal/kunye',
      },
      'legal-privacy-policy': {
        en: '/legal/privacy-policy',
        de: '/legal/datenschutz',
        es: '/legal/privacidad',
        fr: '/legal/confidentialite',
        tr: '/legal/gizlilik',
      },
      'legal-terms': {
        en: '/legal/terms',
        de: '/legal/nutzungsbedingungen',
        es: '/legal/condiciones',
        fr: '/legal/conditions',
        tr: '/legal/kosullar',
      },
      // Linked from the Play Store listing; keep the English path stable.
      'legal-delete-account': {
        en: '/legal/delete-account',
        de: '/legal/konto-loeschen',
        es: '/legal/eliminar-cuenta',
        fr: '/legal/supprimer-compte',
        tr: '/legal/hesabi-sil',
      },
    },
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'i18n_locale',
      redirectOn: 'root',
    },
  },

  app: {
    head: {
      charset: 'utf-8',
      viewport: 'width=device-width, initial-scale=1',
      title: 'Olauda',
      meta: [
        {
          name: 'description',
          content:
            'Share your class schedule, homework, and notes in Olauda, a free school planner without ads.',
        },
        { name: 'author', content: 'Olauda' },
        {
          name: 'robots',
          content: 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1',
        },
        { property: 'og:type', content: 'website' },
        { property: 'og:title', content: 'Olauda' },
        {
          property: 'og:description',
          content:
            'Share your class schedule, homework, and notes in Olauda, a free school planner without ads.',
        },
        { property: 'og:image', content: 'https://olauda.com/og-image.jpg' },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        {
          property: 'og:image:alt',
          content:
            'Two students with backpacks walking up a flight of steps, beside the words “A shared planner for your class.”',
        },
        { property: 'og:site_name', content: 'Olauda' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: 'Olauda' },
        {
          name: 'twitter:description',
          content:
            'Share your class schedule, homework, and notes in Olauda, a free school planner without ads.',
        },
        { name: 'twitter:image', content: 'https://olauda.com/og-image.jpg' },
        {
          name: 'twitter:image:alt',
          content:
            'Two students with backpacks walking up a flight of steps, beside the words “A shared planner for your class.”',
        },
        { name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)' },
        { name: 'theme-color', content: '#101010', media: '(prefers-color-scheme: dark)' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        {
          name: 'google-site-verification',
          content: 'EWIYTbU2hlYorTqIulVfAyKjArTsWmgQ9O9g0Tb0L8c',
        },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg?v=2' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png?v=2' },
        {
          rel: 'preload',
          href: '/fonts/Inter-Latin.woff2',
          as: 'font',
          type: 'font/woff2',
          crossorigin: '',
        },
      ],
      script: [
        {
          type: 'application/ld+json',
          innerHTML: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'WebSite',
                '@id': 'https://olauda.com/#website',
                url: 'https://olauda.com/',
                name: 'Olauda',
                inLanguage: ['en-US', 'de-DE', 'es-PE', 'fr-FR', 'tr-TR'],
                publisher: { '@id': 'https://olauda.com/#organization' },
              },
              {
                '@type': 'WebApplication',
                '@id': 'https://olauda.com/#webapp',
                url: 'https://app.olauda.com',
                name: 'Olauda',
                description:
                  'Share your class schedule, homework, and notes in Olauda, a free school planner without ads.',
                applicationCategory: 'EducationalApplication',
                operatingSystem: 'Web',
                offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
                publisher: { '@id': 'https://olauda.com/#organization' },
              },
              ...STORE_LISTINGS.map(({ store, operatingSystem, url }) => ({
                '@type': 'MobileApplication',
                '@id': `https://olauda.com/#${store}`,
                name: 'Olauda',
                applicationCategory: 'EducationalApplication',
                operatingSystem,
                installUrl: url,
                offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
                publisher: { '@id': 'https://olauda.com/#organization' },
              })),
              {
                '@type': 'Organization',
                '@id': 'https://olauda.com/#organization',
                name: 'Olauda',
                url: 'https://olauda.com/',
                logo: 'https://olauda.com/apple-touch-icon.png?v=2',
                email: 'contact@olauda.com',
                contactPoint: {
                  '@type': 'ContactPoint',
                  email: 'contact@olauda.com',
                  contactType: 'customer support',
                },
              },
            ],
          }),
        },
      ],
    },
  },

  sitemap: {
    // Legal pages are noindex; listing them would only produce Search Console warnings.
    exclude: ['/legal/**', '/de/legal/**', '/es/legal/**', '/fr/legal/**', '/tr/legal/**'],
  },

  nitro: {
    compressPublicAssets: { gzip: true, brotli: true },
  },

  routeRules: {
    '/product': { redirect: { to: '/features', statusCode: 301 } },
    '/de/produkt': { redirect: { to: '/de/funktionen', statusCode: 301 } },
    ...formerHelpRedirects,
    '/fonts/**': {
      headers: { 'cache-control': 'public, max-age=31536000, immutable' },
    },
    '/images/**': {
      headers: { 'cache-control': 'public, max-age=2592000' },
    },
    '/videos/**': {
      headers: { 'cache-control': 'public, max-age=2592000' },
    },
  },

  runtimeConfig: {
    public: {
      appUrl: 'https://app.olauda.com',
      // Our Umami (deploy/analytics); without both, nothing is counted.
      analyticsUrl: '',
      analyticsWebsiteId: '',
    },
  },

  devServer: {
    host: '0.0.0.0',
    port: 3001,
  },
});
