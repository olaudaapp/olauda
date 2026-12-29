/*
 * A made-up class the store screenshots show, answered in place of the API:
 * a week of lessons with three schedule changes, seven tasks (one with a saved
 * solution), notes from class, and the Christmas break ahead. Everything is set
 * on Thursday, 10 December 2026, at 10:12 in Berlin (`NOW`), in the break before
 * the third lesson (`BREAK_NOW`), or before school (`MORNING_NOW`).
 */
import de from '../../src/i18n/locales/de/courses.json' with { type: 'json' };
import en from '../../src/i18n/locales/en/courses.json' with { type: 'json' };
import es from '../../src/i18n/locales/es/courses.json' with { type: 'json' };
import fr from '../../src/i18n/locales/fr/courses.json' with { type: 'json' };
import tr from '../../src/i18n/locales/tr/courses.json' with { type: 'json' };

export const NOW = '2026-12-10T10:12:00+01:00';
export const MORNING_NOW = '2026-12-10T07:12:00+01:00';
export const BREAK_NOW = '2026-12-10T09:41:00+01:00';

// Where the app sends its requests in the demo, which no server answers.
export const API_PATH = '/api';
export const AUTH_PATH = '/demo/auth';

/** Where the group's picture is asked for; the screenshots answer with `groupPicture.jpg`. */
export const GROUP_PICTURE_URL = '/demo/group-picture.jpg';

export const GROUP = '7b0c2f4e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const USER = '11111111-2222-4333-8444-555555555555';
const OWNER = '99999999-2222-4333-8444-555555555555';
const WEEK_START = '2026-12-07';

export const id = (n) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const N = ' ';
export const LOCALES = ['de', 'en', 'es', 'fr', 'tr'];
const courses = {
  de: de.subjects,
  en: en.subjects,
  es: es.subjects,
  fr: fr.subjects,
  tr: tr.subjects,
};

// The class's own language and the foreign language it learns.
const LANGUAGE = {
  de: 'Deutsch',
  en: 'English',
  es: 'Comunicación',
  fr: 'Français',
  tr: 'Türkçe',
};
const FOREIGN = {
  de: 'english',
  en: 'french',
  es: 'english',
  fr: 'english',
  tr: 'english',
};

const SUBJECT_IDS = {
  math: id(1),
  language: id(2),
  foreign: id(3),
  biology: id(4),
  physics: id(5),
  chemistry: id(6),
  history: id(7),
  pe: id(8),
  art: id(9),
  music: id(10),
};

function subjectName(subject, locale) {
  if (subject === 'language') return LANGUAGE[locale];
  if (subject === 'foreign') return courses[locale][FOREIGN[locale]];
  return courses[locale][subject];
}

const ROOMS = {
  math: 'A112',
  language: 'A108',
  foreign: 'A110',
  biology: 'N204',
  physics: 'N101',
  chemistry: 'N105',
  history: 'A114',
  pe: 'H2',
  art: 'K01',
  music: 'M02',
};

// [day, slot, duration, subject]
const TIMETABLE = [
  [1, 1, 2, 'math'],
  [1, 3, 1, 'foreign'],
  [1, 4, 1, 'history'],
  [1, 5, 2, 'biology'],
  [2, 1, 2, 'language'],
  [2, 3, 2, 'physics'],
  [2, 5, 1, 'math'],
  [2, 6, 1, 'art'],
  [3, 1, 1, 'foreign'],
  [3, 2, 1, 'chemistry'],
  [3, 3, 2, 'math'],
  [3, 5, 2, 'pe'],
  [4, 1, 2, 'biology'],
  [4, 3, 1, 'language'],
  [4, 4, 1, 'math'],
  [4, 5, 2, 'chemistry'],
  [5, 1, 1, 'history'],
  [5, 2, 1, 'language'],
  [5, 3, 2, 'foreign'],
  [5, 5, 1, 'math'],
  [5, 6, 1, 'music'],
];
// Where the screen has room for a longer day.
const LAST_LESSON = [4, 7, 1, 'music'];

const lessonId = (i) => id(100 + i);

function lessons(locale, compactDemo) {
  const timetable = compactDemo ? TIMETABLE : [...TIMETABLE, LAST_LESSON];
  return timetable.map(([day, slot, duration, subject], i) => ({
    id: lessonId(i),
    day,
    slot,
    duration,
    room: ROOMS[subject],
    subjectId: SUBJECT_IDS[subject],
    subjectName: subjectName(subject, locale),
    courseId: null,
    courseName: null,
    isDalton: false,
  }));
}

const lessonIndex = (day, slot) =>
  TIMETABLE.findIndex(([d, s]) => d === day && s === slot);

function substitutions(locale, compactDemo) {
  const change = (n, day, slot, fields) => ({
    id: id(n),
    lessonId: lessonId(lessonIndex(day, slot)),
    courseId: null,
    weekStart: WEEK_START,
    day: null,
    slot: null,
    duration: null,
    subject: null,
    room: null,
    cancelled: false,
    createdAt: '2026-12-09T15:20:00Z',
    ...fields,
  });
  return [
    change(300, 4, 4, { room: 'B204' }),
    ...(compactDemo ? [] : [change(301, 5, 5, { cancelled: true })]),
    change(302, 4, 5, {
      subject: subjectName('history', locale),
      room: 'A114',
    }),
  ];
}

const SOLUTION = {
  de: `### a) Scheitelpunktform
f(x) = (x − 3)² − 4
Scheitelpunkt S(3 | −4)
### b) Nullstellen
x₁ = 1 und x₂ = 5`,
  en: `### a) Vertex form
f(x) = (x − 3)² − 4
Vertex V(3, −4)
### b) Zeros
x₁ = 1 and x₂ = 5`,
  es: `### a) Forma de vértice
f(x) = (x − 3)² − 4
Vértice V(3; −4)
### b) Raíces
x₁ = 1 y x₂ = 5`,
  fr: `### a) Forme canonique
f(x) = (x − 3)² − 4
Sommet S(3${N}; −4)
### b) Racines
x₁ = 1 et x₂ = 5`,
  tr: `### a) Tepe noktası biçimi
f(x) = (x − 3)² − 4
Tepe noktası T(3, −4)
### b) Kökler
x₁ = 1 ve x₂ = 5`,
};

// Midnight in Berlin (UTC+1 in December) of the given day.
const due = (day) => `2026-12-${String(day - 1).padStart(2, '0')}T23:00:00Z`;

// By due date, as the API lists them.
const TASKS = [
  {
    n: 2,
    subject: 'history',
    category: 'assignment',
    type: 'homework',
    day: 10,
    de: ['Menschenrechtserklärung von 1789', 'Nach dem Schema aus dem Heft.'],
    en: [
      'Declaration of the Rights of Man',
      'Use the scheme from the workbook.',
    ],
    es: ['Los Derechos del Hombre de 1789', 'Según el esquema del cuaderno.'],
    fr: ['Déclaration des droits de l’homme', 'Selon la méthode du cahier.'],
    tr: ['İnsan Hakları Bildirgesi', 'Defterdeki şemaya göre.'],
  },
  {
    n: 1,
    subject: 'math',
    category: 'assignment',
    type: 'homework',
    day: 11,
    solution: true,
    dueTime: { kind: 'lesson' },
    de: [
      'Quadratische Funktionen, Nr.\u00a03',
      'Gegeben ist f(x) = x² − 6x + 5.\na) Bringe f in Scheitelpunktform und gib den Scheitelpunkt an.\nb) Berechne die Nullstellen von f.',
    ],
    en: [
      'Quadratic functions, no.\u00a03',
      'Given f(x) = x² − 6x + 5.\na) Write f in vertex form and state the vertex.\nb) Find the zeros of f.',
    ],
    es: [
      'Funciones cuadráticas, n.º\u00a03',
      'Dada f(x) = x² − 6x + 5.\na) Escribe f en forma de vértice e indica el vértice.\nb) Calcula las raíces de f.',
    ],
    fr: [
      'Fonctions du second degré, n°3',
      `Soit f(x) = x² − 6x + 5.\na) Écris f sous forme canonique et donne son sommet.\nb) Calcule les racines de f.`,
    ],
    tr: [
      'İkinci dereceden fonksiyonlar, soru\u00a03',
      'f(x) = x² − 6x + 5 veriliyor.\na) f’yi tepe noktası biçiminde yaz ve tepe noktasını belirt.\nb) f’nin köklerini bul.',
    ],
  },
  {
    n: 3,
    subject: 'foreign',
    category: 'assignment',
    type: 'homework',
    day: 14,
    de: ['„The Giver“ Kapitel 4 lesen', 'Drei Schlüsselzitate markieren.'],
    en: ['Read chapter 4 of “Le Petit Prince”', 'Mark three key quotes.'],
    es: ['Leer el capítulo 4 de “The Giver”', 'Marca tres citas clave.'],
    fr: [
      `Lire le chapitre 4 de «${N}The Giver${N}»`,
      'Souligne trois citations clés.',
    ],
    tr: ['“The Giver” 4. bölümü oku', 'Üç önemli alıntıyı işaretle.'],
  },
  {
    n: 4,
    subject: 'language',
    category: 'exam',
    type: 'presentation',
    day: 15,
    de: ['Referat: Lyrik der Romantik', '10 Minuten, mit Handout.'],
    en: ['Presentation: Romantic poetry', '10 minutes, with a handout.'],
    es: ['Exposición: poesía del Romanticismo', '10 minutos, con separata.'],
    fr: [`Exposé${N}: la poésie romantique`, '10 minutes, avec un document.'],
    tr: ['Sunum: Divan şiiri', '10 dakika, el notuyla.'],
  },
  {
    n: 5,
    subject: 'biology',
    category: 'exam',
    type: 'written_exam',
    day: 16,
    lengthMins: 90,
    de: [
      'Klassenarbeit: Genetik & Meiose',
      'Mitose, Meiose, Mendelsche Regeln.',
    ],
    en: ['Exam: Genetics & meiosis', 'Mitosis, meiosis, Mendel’s laws.'],
    es: ['Examen: genética y meiosis', 'Mitosis, meiosis, leyes de Mendel.'],
    fr: [
      `Contrôle${N}: génétique et méiose`,
      'Mitose, méiose, lois de Mendel.',
    ],
    tr: ['Sınav: Genetik ve mayoz', 'Mitoz, mayoz, Mendel yasaları.'],
  },
  {
    n: 6,
    subject: 'chemistry',
    category: 'assignment',
    type: 'submission',
    day: 17,
    de: ['Protokoll zur Titration', 'Mit Messwerten und Auswertung.'],
    en: ['Titration lab report', 'With measurements and evaluation.'],
    es: ['Informe de titulación', 'Con mediciones y análisis.'],
    fr: ['Compte rendu de titrage', 'Avec mesures et analyse.'],
    tr: ['Titrasyon deney raporu', 'Ölçümler ve değerlendirmeyle.'],
  },
  {
    n: 7,
    subject: 'physics',
    category: 'exam',
    type: 'test',
    day: 18,
    lengthMins: 30,
    de: ['Test: Ohmsches Gesetz', 'Reihen- und Parallelschaltung.'],
    en: ['Test: Ohm’s law', 'Series and parallel circuits.'],
    es: ['Prueba: ley de Ohm', 'Circuitos en serie y en paralelo.'],
    fr: [`Interro${N}: loi d’Ohm`, 'Circuits en série et en dérivation.'],
    tr: ['Kısa sınav: Ohm yasası', 'Seri ve paralel devreler.'],
  },
];

// Taken in lessons of this week, the latest first.
const NOTES = [
  {
    n: 1,
    subject: 'biology',
    day: 10,
    slot: 1,
    de: ['Ablauf der Meiose', 'Zellteilung'],
    en: ['Stages of meiosis', 'Cell division'],
    es: ['Fases de la meiosis', 'División celular'],
    fr: ['Les étapes de la méiose', 'Division cellulaire'],
    tr: ['Mayozun evreleri', 'Hücre bölünmesi'],
  },
  {
    n: 2,
    subject: 'biology',
    day: 7,
    slot: 5,
    de: ['Mendelsche Regeln', 'Vererbung'],
    en: ['Mendel’s laws', 'Heredity'],
    es: ['Leyes de Mendel', 'Herencia'],
    fr: ['Les lois de Mendel', 'Hérédité'],
    tr: ['Mendel yasaları', 'Kalıtım'],
  },
];

function note(n, locale) {
  const [title, topic] = n[locale];
  const date = `2026-12-${String(n.day).padStart(2, '0')}`;
  return {
    id: id(2000 + n.n),
    title,
    topic,
    subjectId: SUBJECT_IDS[n.subject],
    courseId: null,
    subjectName: subjectName(n.subject, locale),
    courseName: null,
    courseType: null,
    takesCourse: true,
    excerpt: '',
    attachmentCount: 0,
    cover: null,
    // Monday is the 7th.
    lessonId: lessonId(lessonIndex(n.day - 6, n.slot)),
    lessonDate: date,
    createdBy: null,
    createdByName: null,
    createdAt: `${date}T13:00:00Z`,
    updatedAt: `${date}T13:00:00Z`,
  };
}

const CHECKED = [id(1002)];
const PINNED = [id(1005)];

function task(t, locale) {
  const [title, description] = t[locale];
  return {
    id: id(1000 + t.n),
    category: t.category,
    type: t.type,
    title,
    subjectId: SUBJECT_IDS[t.subject],
    courseId: null,
    subjectName: subjectName(t.subject, locale),
    courseName: null,
    takesCourse: true,
    description,
    attachments: [],
    dueDate: due(t.day),
    dueTime: t.dueTime ?? null,
    individualDates: null,
    lengthMins: t.lengthMins ?? null,
    createdBy: OWNER,
    createdByName: null,
    createdByEmail: null,
    editorNote: '',
    canGenerateSolution: t.category === 'assignment',
    solution: t.solution ? SOLUTION[locale] : null,
    createdAt: '2026-12-08T14:00:00Z',
    updatedAt: '2026-12-08T14:00:00Z',
  };
}

const ALL_ROLES_USER = Object.fromEntries(
  [
    'edit_group_profile',
    'edit_subjects_courses',
    'edit_schedule',
    'create_items',
    'create_notes',
    'attach_files',
    'manage_notes',
    'manage_schedule_changes',
    'manage_announcements',
    'moderate_members',
    'mute_members',
    'edit_other_content',
    'delete_other_content',
    'invite_members',
    'share_outside',
  ].map((p) => [p, 'admin']),
);
Object.assign(ALL_ROLES_USER, {
  create_items: 'user',
  create_notes: 'user',
  attach_files: 'user',
  invite_members: 'user',
  share_outside: 'user',
});

const GROUP_NAME = {
  de: 'Klasse 10b',
  en: 'Class 10b',
  es: '4.° B',
  fr: 'Seconde B',
  tr: '10-B',
};

const WEEK = {
  scheduleConfig: {
    startTime: '08:00',
    totalSlots: 8,
    lessonDurationMins: 45,
    breaks: { 2: 20, 4: 15 },
    dayBreaks: {},
  },
  schoolDays: [1, 2, 3, 4, 5],
};

function group(locale) {
  return {
    id: GROUP,
    name: GROUP_NAME[locale],
    ownerId: OWNER,
    role: 'user',
    ...WEEK,
    keptDays: 365,
    avatarUrl: GROUP_PICTURE_URL,
    permissions: ALL_ROLES_USER,
    groupType: 'regular',
    daltonEnabled: false,
    holidayRegion: { country: 'DE', subdivision: 'DE-BE', group: null },
    timeZone: 'Europe/Berlin',
    // Without notes to create, home leaves out its upload button.
    effectivePermissions: ['create_items', 'attach_files', 'invite_members'],
    courseSetup: 'not_needed',
    personalized: false,
    banned: false,
    muted: false,
  };
}

const HOLIDAYS = [
  {
    kind: 'school',
    startDate: '2026-12-21',
    endDate: '2027-01-02',
    name: {
      de: 'Weihnachtsferien',
      en: 'Christmas break',
      es: 'Vacaciones de Navidad',
      fr: 'Vacances de Noël',
      tr: 'Noel tatili',
    },
    addedByGroup: false,
  },
  {
    kind: 'public',
    startDate: '2026-12-25',
    endDate: '2026-12-26',
    name: {
      de: 'Weihnachten',
      en: 'Christmas',
      es: 'Navidad',
      fr: 'Noël',
      tr: 'Noel',
    },
    addedByGroup: false,
  },
];

function subjects(locale) {
  return Object.entries(SUBJECT_IDS).map(([subject, subjectId]) => ({
    id: subjectId,
    name: subjectName(subject, locale),
    category: 'core',
    isDalton: false,
    courses: [],
  }));
}

function me(locale) {
  return {
    id: USER,
    email: 'demo@example.com',
    role: 'user',
    courses: [],
    mfaEnabled: false,
    hasPassword: true,
    username: 'Demo',
    preferences: {
      theme: 'light',
      language: locale,
      tasks: { archiveChecked: 'never', solutionLength: 'standard' },
      schedule: {
        highlightNextLesson: true,
        nowMarker: true,
        nowMarkerTime: 'remaining',
        includeBreaksInFreeTime: false,
      },
      home: { tagline: true },
      dismissedNotices: [
        'personalizedTasks',
        'personalizedSchedule',
        'personalizedNotes',
      ],
    },
  };
}

/** The answer to an API request, or undefined for one the screenshots do not need. */
export function respond(
  method,
  path,
  query,
  locale,
  { compactDemo = false } = {},
) {
  const g = `/groups/${GROUP}`;
  // Leaves the last rows clear of a phone's floating buttons and bottom edge.
  const tasks = compactDemo ? TASKS.slice(0, 5) : TASKS;
  const routes = {
    'GET /auth/me': () => me(locale),
    'GET /groups/status': () => ({
      authenticated: true,
      groups: [group(locale)],
      landingGroupId: GROUP,
    }),
    'GET /system/access': () => ({ registrationOpen: true, shutdown: false }),
    'GET /system/status': () => ({}),
    'GET /system-announcements': () => [],
    'GET /user/checks': () => ({ itemIds: CHECKED }),
    'GET /user/pins': () => ({ itemIds: PINNED }),
    'GET /user/visibility': () => ({ archived: [], kept: [] }),
    'POST /user/activity/pageload': () => null,
    [`GET ${g}`]: () => group(locale),
    [`POST ${g}/visit`]: () => null,
    [`GET ${g}/announcements`]: () => [],
    [`GET ${g}/suggestions`]: () => ({
      homeworkQuestion: null,
      recheckAt: '2026-12-11T12:00:00Z',
    }),
    [`GET ${g}/schedule/timetables`]: () => ({
      timetables: [
        {
          id: id(2000),
          startsOn: null,
          ...WEEK,
          hasAbWeeks: false,
          createdOn: '2026-08-24',
        },
      ],
      lessons: lessons(locale, compactDemo),
      shortDays: [],
      pastCourses: [],
      hiddenByCourses: 0,
    }),
    [`GET ${g}/schedule/subs`]: () => substitutions(locale, compactDemo),
    [`GET ${g}/schedule/subjects`]: () => subjects(locale),
    [`GET ${g}/schedule/holidays`]: () => HOLIDAYS,
    [`GET ${g}/notes`]: () => ({
      notes: NOTES.map((n) => note(n, locale)),
      hiddenByCourses: 0,
    }),
    [`GET ${g}/members`]: () => [],
    [`GET ${g}/shares`]: () => ({ taskIds: [], noteIds: [] }),
    [`GET ${g}/items`]: () => ({
      items:
        query.get('archived') === 'true'
          ? []
          : tasks.map((t) => task(t, locale)),
      hiddenByCourses: 0,
    }),
  };
  const key = `${method} ${path}`;
  if (routes[key]) return { body: routes[key]() };
  const itemMatch = path.match(new RegExp(`^${g}/items/([0-9a-f-]+)$`));
  if (method === 'GET' && itemMatch) {
    const t = tasks.find((x) => id(1000 + x.n) === itemMatch[1]);
    if (t) return { body: task(t, locale) };
  }
  return undefined;
}
