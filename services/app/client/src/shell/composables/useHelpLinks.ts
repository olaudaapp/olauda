import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { SupportedLocale } from '@/i18n';
import { HOMEPAGE_URL } from '@/shell/utils/homepage';

type HelpPage = 'start' | 'members' | 'courses';

// The help lives on the homepage; paths mirror its services/homepage/client/app/utils/help.ts.
// A section's anchor is the same in every language.
const HELP_PATHS: Record<SupportedLocale, Record<HelpPage, string>> = {
  en: {
    start: '/help',
    members: '/help/members',
    courses: '/help/subjects-and-courses',
  },
  de: {
    start: '/de/hilfe',
    members: '/de/hilfe/mitglieder',
    courses: '/de/hilfe/faecher-und-kurse',
  },
  es: {
    start: '/es/ayuda',
    members: '/es/ayuda/miembros',
    courses: '/es/ayuda/materias-y-cursos',
  },
  fr: {
    start: '/fr/aide',
    members: '/fr/aide/membres',
    courses: '/fr/aide/matieres-et-cours',
  },
  tr: {
    start: '/tr/yardim',
    members: '/tr/yardim/uyeler',
    courses: '/tr/yardim/dersler-ve-kurslar',
  },
};

export function useHelpLinks() {
  const { locale } = useI18n<[], SupportedLocale>();

  const urlOf = (page: HelpPage, section = '') =>
    computed(
      () => `${HOMEPAGE_URL}${HELP_PATHS[locale.value][page]}${section}`,
    );

  return {
    helpUrl: urlOf('start'),
    memberHelpUrl: urlOf('members', '#roles'),
    courseHelpUrl: urlOf('courses', '#filter'),
  };
}
