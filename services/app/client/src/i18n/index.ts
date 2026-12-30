import { readonly, ref } from 'vue';
import { createI18n } from 'vue-i18n';
import type en from '@/i18n/locales/en';
import { isNativeApp } from '@/api/platform';
import { compileMessage } from './messageCompiler';

const LOCALE_KEY = 'user-locale';
const SUPPORTED_LOCALES = ['de', 'en', 'es', 'fr', 'tr'] as const;
type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
type MessageSchema = typeof en;

/** Each language is named in itself, so it can be found from any other. */
const LOCALE_NAMES: Record<SupportedLocale, string> = {
  de: 'Deutsch',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  tr: 'Türkçe',
};
export const LOCALE_OPTIONS = SUPPORTED_LOCALES.map((locale) => ({
  value: locale,
  label: LOCALE_NAMES[locale],
}));

export const isSupportedLocale = (value: string): value is SupportedLocale =>
  (SUPPORTED_LOCALES as readonly string[]).includes(value);

/**
 * The native apps show the device's language and offer no choice, like the
 * other apps on the phone; the account's saved language is the web's alone.
 */
export const languageFollowsDevice: boolean = isNativeApp;

function deviceLocale(): SupportedLocale {
  const language = navigator.language?.split('-')[0] ?? '';
  return isSupportedLocale(language) ? language : 'en';
}

function getInitialLocale(): SupportedLocale {
  if (languageFollowsDevice) return deviceLocale();

  try {
    const saved = localStorage.getItem(LOCALE_KEY);
    if (saved && isSupportedLocale(saved)) return saved;
    const locale = deviceLocale();
    localStorage.setItem(LOCALE_KEY, locale);
    return locale;
  } catch (error) {
    // Private mode or blocked storage.
    console.warn('Could not access localStorage:', error);
    return 'en';
  }
}

// One chunk per language, so a visit downloads only the language it shows.
const messageLoaders: Record<
  SupportedLocale,
  () => Promise<{ default: MessageSchema }>
> = {
  de: () => import('@/i18n/locales/de'),
  en: () => import('@/i18n/locales/en'),
  es: () => import('@/i18n/locales/es'),
  fr: () => import('@/i18n/locales/fr'),
  tr: () => import('@/i18n/locales/tr'),
};

// French treats 0 as singular in two-part plurals; three-part ones already
// have a dedicated zero branch.
function frenchPluralRule(choice: number, choicesLength: number): number {
  if (choicesLength <= 1) return 0;
  if (choicesLength === 2) return choice <= 1 ? 0 : 1;
  return choice === 0 ? 0 : choice === 1 ? 1 : 2;
}

const initialLocale = getInitialLocale();
const chosen = ref<SupportedLocale>(initialLocale);
/** The language the user chose, also while a page shows in one of its own. */
export const chosenLocale = readonly(chosen);

const i18n = createI18n({
  legacy: false,
  locale: initialLocale,
  // locales.test.ts keeps every language's keys identical, so a fallback would
  // never be used and would only make another language load too.
  fallbackLocale: false,
  messageCompiler: compileMessage,
  pluralRules: { fr: frenchPluralRule },
  // Filled by loadLocale; typed as complete so `tm` keeps each message's shape.
  messages: {} as Record<SupportedLocale, MessageSchema>,
});

const loadingLocales = new Map<SupportedLocale, Promise<void>>();

/** Fetches a language's messages once; switch to it only after this resolves. */
export function loadLocale(locale: SupportedLocale): Promise<void> {
  let loading = loadingLocales.get(locale);
  if (!loading) {
    loading = messageLoaders[locale]().then(({ default: messages }) => {
      i18n.global.setLocaleMessage(locale, messages);
    });
    loading.catch(() => loadingLocales.delete(locale));
    loadingLocales.set(locale, loading);
  }
  return loading;
}

/** Set while a page shows that exists in this language only. */
let pageLocale: SupportedLocale | null = null;

function showLocale() {
  const locale = pageLocale ?? chosen.value;
  i18n.global.locale.value = locale;
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('lang', locale);
  }
}
showLocale();

/**
 * Shows everything in `locale`, whatever the user chose, for as long as a page
 * is on screen that exists in this language only; `null` ends it. Its messages
 * have to be loaded.
 */
export function showPageIn(locale: SupportedLocale | null): void {
  if (locale === pageLocale) return;
  pageLocale = locale;
  showLocale();
}

let requestedLocale: SupportedLocale | null = null;

/**
 * Shows the app in `locale` once its messages are in, and keeps the choice
 * for the next visit. A later switch that finishes first wins.
 */
export async function switchLocale(locale: SupportedLocale): Promise<void> {
  requestedLocale = locale;
  await loadLocale(locale);
  if (requestedLocale !== locale) return;
  chosen.value = locale;
  showLocale();
  if (!languageFollowsDevice) {
    try {
      localStorage.setItem(LOCALE_KEY, locale);
    } catch {
      // Without storage the choice lasts until the page is left.
    }
  }
}

// Android keeps the app running when the device's language changes.
if (languageFollowsDevice && typeof window !== 'undefined') {
  window.addEventListener('languagechange', () => {
    void switchLocale(deviceLocale());
  });
}

/** Resolves once the language the app starts in can be shown. */
export const initialLocaleReady = loadLocale(initialLocale);

export default i18n;
export { SUPPORTED_LOCALES };
export type { SupportedLocale };
