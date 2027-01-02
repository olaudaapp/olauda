/*
 * The help pages: which articles there are, how they are grouped, and their
 * address in each language. nuxt.config.ts reads the addresses, so it stays
 * free of Vue. Each article has a page in pages/help, its title in
 * locales/help.<language>.json and its text in content/help/<language>.
 *
 * Installed apps link to the start, members#roles and courses#filter
 * (services/app/client/src/shell/composables/useHelpLinks.ts), so these
 * addresses and sections stay.
 */

export type HelpLocale = 'en' | 'de' | 'es' | 'fr' | 'tr';

/** Where the help starts in each language; every article's address begins with it. */
export const HELP_PATHS = {
  en: '/help',
  de: '/hilfe',
  es: '/ayuda',
  fr: '/aide',
  tr: '/yardim',
} as const satisfies Record<HelpLocale, string>;

interface HelpArticle {
  id: string;
  /** None for an article whose page brings its own texts; nuxt.config.ts names its address. */
  slugs?: Record<HelpLocale, string>;
}

interface HelpTopic {
  id: string;
  articles: readonly HelpArticle[];
}

export const HELP_TOPICS = [
  {
    id: 'start',
    articles: [
      {
        id: 'get-started',
        slugs: {
          en: 'get-started',
          de: 'erste-schritte',
          es: 'primeros-pasos',
          fr: 'premiers-pas',
          tr: 'ilk-adimlar',
        },
      },
      {
        id: 'navigation',
        slugs: {
          en: 'find-your-way-around',
          de: 'zurechtfinden',
          es: 'orientarse',
          fr: 'se-reperer',
          tr: 'uygulamayi-tani',
        },
      },
      {
        id: 'apps',
        slugs: { en: 'apps', de: 'apps', es: 'apps', fr: 'applis', tr: 'uygulamalar' },
      },
    ],
  },
  {
    id: 'groups',
    articles: [
      {
        id: 'groups',
        slugs: { en: 'groups', de: 'gruppen', es: 'grupos', fr: 'groupes', tr: 'gruplar' },
      },
      {
        id: 'members',
        slugs: { en: 'members', de: 'mitglieder', es: 'miembros', fr: 'membres', tr: 'uyeler' },
      },
      {
        id: 'permissions',
        slugs: {
          en: 'roles-and-permissions',
          de: 'rollen-und-berechtigungen',
          es: 'roles-y-permisos',
          fr: 'roles-et-autorisations',
          tr: 'roller-ve-izinler',
        },
      },
      {
        id: 'group-settings',
        slugs: {
          en: 'group-settings',
          de: 'gruppeneinstellungen',
          es: 'configuracion-del-grupo',
          fr: 'parametres-du-groupe',
          tr: 'grup-ayarlari',
        },
      },
    ],
  },
  {
    id: 'schedule',
    articles: [
      {
        id: 'schedule',
        slugs: {
          en: 'schedule',
          de: 'stundenplan',
          es: 'horario',
          fr: 'emploi-du-temps',
          tr: 'ders-programi',
        },
      },
      {
        id: 'schedule-setup',
        slugs: {
          en: 'set-up-the-schedule',
          de: 'stundenplan-einrichten',
          es: 'configurar-el-horario',
          fr: 'configurer-l-emploi-du-temps',
          tr: 'ders-programini-ayarla',
        },
      },
      {
        id: 'schedule-changes',
        slugs: {
          en: 'schedule-changes',
          de: 'planaenderungen',
          es: 'cambios-de-horario',
          fr: 'changements-d-horaire',
          tr: 'program-degisiklikleri',
        },
      },
      {
        id: 'courses',
        slugs: {
          en: 'subjects-and-courses',
          de: 'faecher-und-kurse',
          es: 'materias-y-cursos',
          fr: 'matieres-et-cours',
          tr: 'dersler-ve-kurslar',
        },
      },
      {
        id: 'calendar',
        slugs: {
          en: 'calendar',
          de: 'kalender',
          es: 'calendario',
          fr: 'calendrier',
          tr: 'takvim',
        },
      },
    ],
  },
  {
    id: 'tasks',
    articles: [
      {
        id: 'tasks',
        slugs: { en: 'tasks', de: 'aufgaben', es: 'tareas', fr: 'taches', tr: 'gorevler' },
      },
      {
        id: 'task-list',
        slugs: {
          en: 'task-list',
          de: 'aufgabenliste',
          es: 'lista-de-tareas',
          fr: 'liste-des-taches',
          tr: 'gorev-listesi',
        },
      },
      {
        id: 'notes',
        slugs: { en: 'notes', de: 'notizen', es: 'apuntes', fr: 'notes', tr: 'notlar' },
      },
      {
        id: 'files',
        slugs: { en: 'files', de: 'dateien', es: 'archivos', fr: 'fichiers', tr: 'dosyalar' },
      },
      {
        id: 'announcements',
        slugs: {
          en: 'announcements',
          de: 'ankuendigungen',
          es: 'anuncios',
          fr: 'annonces',
          tr: 'duyurular',
        },
      },
    ],
  },
  {
    id: 'ai',
    articles: [
      {
        id: 'ai-features',
        slugs: {
          en: 'ai-features',
          de: 'ki-funktionen',
          es: 'funciones-de-ia',
          fr: 'fonctions-ia',
          tr: 'yapay-zeka-ozellikleri',
        },
      },
      { id: 'ai-assistants' },
    ],
  },
  {
    id: 'account',
    articles: [
      {
        id: 'security',
        slugs: {
          en: 'security',
          de: 'sicherheit',
          es: 'seguridad',
          fr: 'securite',
          tr: 'guvenlik',
        },
      },
      {
        id: 'preferences',
        slugs: {
          en: 'preferences',
          de: 'einstellungen',
          es: 'preferencias',
          fr: 'preferences',
          tr: 'tercihler',
        },
      },
      {
        id: 'your-data',
        slugs: {
          en: 'your-data',
          de: 'deine-daten',
          es: 'tus-datos',
          fr: 'tes-donnees',
          tr: 'verilerin',
        },
      },
      {
        id: 'troubleshooting',
        slugs: {
          en: 'troubleshooting',
          de: 'probleme-loesen',
          es: 'solucion-de-problemas',
          fr: 'depannage',
          tr: 'sorun-giderme',
        },
      },
    ],
  },
] as const satisfies readonly HelpTopic[];

export type HelpTopicId = (typeof HELP_TOPICS)[number]['id'];
export type HelpArticleId = (typeof HELP_TOPICS)[number]['articles'][number]['id'];

/** Every article in reading order, with the topic it belongs to. */
export const HELP_ARTICLES = HELP_TOPICS.flatMap(({ id: topic, articles }) =>
  articles.map((article: HelpArticle & { id: HelpArticleId }) => ({ ...article, topic })),
);

export type HelpRouteName = `help-${HelpArticleId}`;

export const helpRouteName = (id: HelpArticleId): HelpRouteName => `help-${id}`;

/** The article a page shows by its route name without the locale; none on the help's start page. */
export const helpArticleOfRoute = (routeName: string | undefined) =>
  HELP_ARTICLES.find(({ id }) => helpRouteName(id) === routeName);
