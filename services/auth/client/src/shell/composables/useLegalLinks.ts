import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { SupportedLocale } from '@/i18n';

type LegalPage = 'imprint' | 'privacy' | 'terms';

// Legal pages live on the homepage; paths mirror its i18n customRoutes in services/homepage/client/nuxt.config.ts.
const LEGAL_PATHS: Record<SupportedLocale, Record<LegalPage, string>> = {
  en: {
    imprint: '/legal/imprint',
    privacy: '/legal/privacy-policy',
    terms: '/legal/terms',
  },
  de: {
    imprint: '/de/legal/impressum',
    privacy: '/de/legal/datenschutz',
    terms: '/de/legal/nutzungsbedingungen',
  },
  es: {
    imprint: '/es/legal/aviso-legal',
    privacy: '/es/legal/privacidad',
    terms: '/es/legal/condiciones',
  },
  fr: {
    imprint: '/fr/legal/mentions-legales',
    privacy: '/fr/legal/confidentialite',
    terms: '/fr/legal/conditions',
  },
  tr: {
    imprint: '/tr/legal/kunye',
    privacy: '/tr/legal/gizlilik',
    terms: '/tr/legal/kosullar',
  },
};

// A build without the variable still links to the live legal pages instead
// of failing as the module loads.
const HOMEPAGE_URL = (
  (import.meta.env.VITE_HOMEPAGE_URL as string | undefined) ||
  'https://olauda.com'
).replace(/\/$/, '');

export function useLegalLinks() {
  const { locale } = useI18n<[], SupportedLocale>();

  const paths = computed(() => LEGAL_PATHS[locale.value]);

  const imprintUrl = computed(() => `${HOMEPAGE_URL}${paths.value.imprint}`);
  const privacyPolicyUrl = computed(
    () => `${HOMEPAGE_URL}${paths.value.privacy}`,
  );
  const termsUrl = computed(() => `${HOMEPAGE_URL}${paths.value.terms}`);

  return { imprintUrl, privacyPolicyUrl, termsUrl };
}
