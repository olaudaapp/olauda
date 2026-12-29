/*
 * The timetables of the seeded groups. Built-in subjects go by their key
 * (`courses.subjects.*` in the app's locales), others by the name typed in.
 */

/** `[day, slot, duration, subject, room, course]` */
const lesson = ([day, slot, duration, subject, room, course], abWeek) => ({
  day,
  slot,
  duration,
  subject,
  room: room ?? null,
  course: course ?? null,
  ...(abWeek && { abWeek }),
});

/**
 * `lessons` with some of them different: `[day, slot, change]`, or without the
 * change to leave the lesson out.
 */
const changed = (lessons, changes) =>
  lessons.flatMap((lesson) => {
    const found = changes.find(
      ([day, slot]) => day === lesson.day && slot === lesson.slot,
    );
    if (!found) return [lesson];
    return found[2] ? [{ ...lesson, sameAs: lesson.slot, ...found[2] }] : [];
  });

const parallel = (day, slot, duration, subject, rooms) =>
  Object.entries(rooms).map(([course, room]) =>
    lesson([day, slot, duration, subject, room, course]),
  );

/** A tenth grade with a long day three times a week. */
export const SCHOOL_CLASS = {
  config: {
    startTime: '07:55',
    totalSlots: 9,
    lessonDurationMins: 45,
    breaks: { 2: 20, 4: 20, 6: 5, 7: 5 },
    dayBreaks: { 5: { 2: 20, 4: 15 } },
    shortDay: {
      startTime: '07:55',
      lessonDurationMins: 30,
      breaks: { 2: 15, 4: 15 },
    },
  },
  subjects: [
    { name: 'german', category: 'core' },
    { name: 'math', category: 'core' },
    { name: 'english', category: 'core' },
    { name: 'biology', category: 'core' },
    { name: 'chemistry', category: 'core' },
    { name: 'physics', category: 'core' },
    { name: 'history', category: 'core' },
    { name: 'geography', category: 'core' },
    { name: 'Sowi', category: 'core' },
    { name: 'pe', category: 'core' },
    { name: 'art', category: 'core' },
    { name: 'homeroom', category: 'core' },
    {
      name: '2. Fremdsprache',
      category: 'elective',
      courses: [
        { name: 'Franz (Dupont)' },
        { name: 'Latein Hr. Wolters' },
        { name: 'spanisch' },
      ],
    },
    {
      name: 'religion',
      category: 'elective',
      courses: [
        { name: 'evangelisch' },
        { name: 'kath.' },
        { name: 'Praktische Philosophie' },
      ],
    },
    {
      name: 'elective',
      category: 'elective',
      courses: [
        { name: 'Informatik' },
        { name: 'DG (Darstellen+Gestalten)' },
        { name: 'NW Bio/Chemie' },
        { name: 'Hauswirtschaft' },
      ],
    },
    {
      name: 'Förder / AG',
      category: 'extra',
      courses: [
        { name: 'Mathe Förder' },
        { name: 'Schülerzeitung' },
        { name: 'Fußball AG' },
      ],
    },
  ],
  lessons: [
    lesson([1, 1, 2, 'german', 'B204']),
    lesson([1, 3, 2, 'math', 'B204']),
    lesson([1, 5, 1, 'english', 'B204']),
    lesson([1, 6, 1, 'Sowi', 'B204']),
    ...parallel(1, 8, 2, 'elective', {
      Informatik: 'PC2',
      'DG (Darstellen+Gestalten)': 'Aula',
      'NW Bio/Chemie': 'N105',
      Hauswirtschaft: 'Küche UG',
    }),
    ...parallel(2, 1, 2, '2. Fremdsprache', {
      'Franz (Dupont)': 'B201',
      'Latein Hr. Wolters': 'A017',
      spanisch: 'B207',
    }),
    lesson([2, 3, 1, 'physics', 'N012']),
    lesson([2, 4, 1, 'english', 'B204']),
    lesson([2, 5, 2, 'pe', 'Halle 2']),
    lesson([3, 1, 1, 'math', 'B204']),
    lesson([3, 2, 1, 'history', 'B204']),
    lesson([3, 3, 2, 'chemistry', 'N107']),
    lesson([3, 5, 2, 'german', 'B204']),
    ...parallel(3, 8, 2, 'Förder / AG', {
      'Mathe Förder': 'B110',
      Schülerzeitung: 'Redaktion',
      'Fußball AG': 'Sportplatz',
    }),
    lesson([4, 1, 2, 'biology', 'N105']),
    lesson([4, 3, 1, 'history', 'B204']),
    lesson([4, 4, 1, 'geography', 'A112']),
    ...parallel(4, 5, 2, 'religion', {
      evangelisch: 'B203',
      'kath.': 'B204',
      'Praktische Philosophie': 'A009',
    }),
    ...parallel(4, 8, 1, 'elective', {
      Informatik: 'PC2',
      'DG (Darstellen+Gestalten)': 'Aula',
      'NW Bio/Chemie': 'N105',
      Hauswirtschaft: 'Küche UG',
    }),
    lesson([5, 1, 1, 'math', 'B204']),
    lesson([5, 2, 1, 'english', 'B204']),
    lesson([5, 3, 2, 'art', 'K1']),
    ...parallel(5, 5, 1, '2. Fremdsprache', {
      'Franz (Dupont)': 'B201',
      'Latein Hr. Wolters': 'A017',
      spanisch: null,
    }),
    lesson([5, 6, 1, 'homeroom', 'B204']),
  ],
};

/** The same class before: later in the morning, and some lessons swapped. */
export const SCHOOL_CLASS_BEFORE = {
  ...SCHOOL_CLASS,
  config: {
    startTime: '08:10',
    totalSlots: 9,
    lessonDurationMins: 45,
    breaks: { 2: 25, 4: 15, 6: 45 },
    dayBreaks: {},
  },
  lessons: changed(SCHOOL_CLASS.lessons, [
    [2, 3, { slot: 4 }],
    [2, 4, { slot: 3, room: 'A101' }],
    [4, 3, { slot: 4, room: 'A101' }],
    [4, 4, { slot: 3 }],
    [5, 1, { slot: 2, room: 'A101' }],
    [5, 2, { slot: 1, room: 'A101' }],
  ]),
};

/** And from the second half of the year on. */
export const SCHOOL_CLASS_NEXT = {
  ...SCHOOL_CLASS,
  lessons: [
    ...changed(SCHOOL_CLASS.lessons, [
      [1, 5, { slot: 6 }],
      [1, 6],
      [3, 3, { room: 'N103' }],
      [5, 3],
    ]),
    lesson([1, 5, 1, 'geography', 'A112']),
    lesson([5, 3, 1, 'Sowi', 'B204']),
    lesson([5, 4, 1, 'physics', 'N012']),
  ],
};

// The courses of a year run in bars: everyone picks one course per bar.
// `[day, slot, duration]` for the bar, `[subject, course, type, room]` in it.
const BARS = [
  {
    times: [
      [1, 1, 2],
      [3, 4, 2],
      [5, 3, 1],
    ],
    courses: [
      ['math', 'KRÄ', 'lk', 'C301'],
      ['english', 'WIN', 'lk', 'C304'],
      ['german', 'SCHU', 'lk', 'C302'],
      ['biology', 'HOF', 'lk', 'N204'],
      ['Pädagogik', 'LAU', 'lk', 'C210'],
    ],
  },
  {
    times: [
      [2, 1, 2],
      [4, 4, 2],
      [1, 6, 1],
    ],
    courses: [
      ['history', 'VOS', 'lk', 'C306'],
      ['english', 'BRN', 'lk', 'C304'],
      ['chemistry', 'ÖZT', 'lk', 'N107'],
      ['geography', 'LIN', 'lk', 'A112'],
      ['pe', 'TER', 'lk', 'Halle 1'],
      ['Sozialwissenschaften', 'DOG', 'lk', 'C211'],
    ],
  },
  {
    times: [
      [1, 4, 2],
      [4, 1, 1],
    ],
    courses: [
      ['german', 'BER', 'gk', 'C302'],
      ['german', 'KOW', 'gk', 'C303'],
      ['math', 'NEU', 'gk', 'C301'],
      ['physics', 'STR', 'gk', 'N012'],
      ['art', 'MEI', 'gk', 'K1'],
    ],
  },
  {
    times: [
      [2, 4, 2],
      [5, 1, 1],
    ],
    courses: [
      ['math', 'SHR', 'gk', 'C301'],
      ['math', 'KRÄ 2', 'gk', 'C305'],
      ['english', 'HAM', 'gk', 'C304'],
      ['history', 'PET', 'gk', 'C306'],
      ['biology', 'WEI', 'gk', 'N204'],
    ],
  },
  {
    times: [
      [3, 1, 2],
      [5, 2, 1],
    ],
    courses: [
      ['german', 'SCHU 2', 'gk', 'C302'],
      ['english', 'WIN 2', 'gk', 'C304'],
      ['cs', 'TAN', 'gk', 'PC1'],
      ['geography', 'LIN 2', 'gk', 'A112'],
      ['spanish', 'GAR (neu)', 'gk', 'B207'],
    ],
  },
  {
    times: [
      [4, 2, 2],
      [2, 3, 1],
    ],
    courses: [
      ['religion', 'kath. BEC', 'gk', 'C210'],
      ['religion', 'ev. KLE', 'gk', 'C208'],
      ['philosophy', 'ADL', 'gk', 'C209'],
      ['philosophy', 'ADL 2', 'gk', null],
    ],
  },
  {
    times: [
      [5, 4, 2],
      [1, 3, 1],
    ],
    courses: [
      ['Sozialwissenschaften', 'DOG 2', 'gk', 'C211'],
      ['Pädagogik', 'LAU 2', 'gk', 'C210'],
      ['Psychologie', 'RIC', 'gk', 'C212'],
      ['chemistry', 'ÖZT 2', 'gk', 'N107'],
      ['history', 'VOS bili', 'gk', 'C306'],
    ],
  },
  {
    times: [
      [2, 6, 2],
      [3, 6, 1],
    ],
    courses: [
      ['french', 'DUP', 'gk', 'B201'],
      ['latin', 'WOL', 'gk', 'A017'],
      ['music', 'KEL', 'gk', 'M1'],
      ['theater', 'DRU', 'gk', 'Aula'],
      ['turkish', 'YIL', 'gk', 'B209'],
    ],
  },
  {
    times: [
      [3, 8, 2],
      [4, 6, 1],
    ],
    courses: [
      ['pe', 'Volleyball TER', 'gk', 'Halle 1'],
      ['pe', 'Fitness SAN', 'gk', 'Halle 3'],
      ['pe', 'Schwimmen!! BOR', 'gk', 'Hallenbad'],
    ],
  },
  {
    times: [[2, 8, 2]],
    courses: [
      ['Geschichte Zusatz', 'PET', 'zk', 'C306'],
      ['SoWi Zusatz', 'DOG', 'zk', 'C211'],
    ],
  },
];

const MANDATORY = ['german', 'math', 'english', 'pe'];

function yearSubjects() {
  const subjects = new Map();
  for (const [name, course, type] of BARS.flatMap((bar) => bar.courses)) {
    if (!subjects.has(name)) {
      const category =
        type === 'zk'
          ? 'zk'
          : MANDATORY.includes(name)
            ? 'mandatory'
            : 'optional';
      subjects.set(name, { name, category, courses: [] });
    }
    subjects.get(name).courses.push({ name: course, type });
  }
  return [...subjects.values()];
}

/** The first year of the Abitur, with Dalton hours. */
export const YEAR_GROUP = {
  config: {
    startTime: '08:00',
    totalSlots: 9,
    lessonDurationMins: 45,
    breaks: { 2: 20, 5: 25, 7: 10 },
    dayBreaks: {},
  },
  bars: BARS,
  subjects: yearSubjects(),
  lessons: [
    ...BARS.flatMap(({ times, courses }) =>
      times.flatMap(([day, slot, duration]) =>
        courses.map(([subject, course, , room]) =>
          lesson([day, slot, duration, subject, room, course]),
        ),
      ),
    ),
    { ...lesson([3, 3, 1, null, null]), dalton: true },
    { ...lesson([5, 6, 1, null, 'Aula']), dalton: true },
  ],
};

/** An eighth grade whose owner gave up on Wednesday. */
export const HALF_ENTERED_CLASS = {
  config: {
    startTime: '08:00',
    totalSlots: 7,
    lessonDurationMins: 45,
    breaks: { 2: 15, 4: 20 },
    dayBreaks: {},
  },
  subjects: [
    { name: 'math', category: 'core' },
    { name: 'german', category: 'core' },
    { name: 'english', category: 'core' },
    { name: 'pe', category: 'core' },
    { name: 'Bio oder Physik (epochal)', category: 'core' },
    { name: 'musik??', category: 'core' },
  ],
  lessons: [
    [1, 1, 1, 'math'],
    [1, 2, 1, 'math'],
    [1, 3, 2, 'german', '12'],
    [1, 5, 1, 'english'],
    [1, 6, 1, 'musik??', 'Musikraum'],
    [2, 1, 2, 'pe', 'sporthalle'],
    [2, 3, 1, 'english'],
    [2, 4, 1, 'math', '12'],
    [2, 5, 2, 'Bio oder Physik (epochal)', 'N3 oder N4'],
    [3, 1, 2, 'german', '12'],
  ].map((entry) => lesson(entry)),
};

/**
 * A French class: no Wednesday afternoon, lessons on Saturday, and some only
 * in semaine A or semaine B.
 */
export const FRENCH_CLASS = {
  config: {
    startTime: '08:05',
    totalSlots: 8,
    lessonDurationMins: 55,
    breaks: { 2: 15, 4: 75, 6: 15 },
    dayBreaks: { 3: { 2: 15 }, 6: { 2: 15 } },
  },
  schoolDays: [1, 2, 3, 4, 5, 6],
  subjects: [
    { name: 'math', category: 'core' },
    { name: 'french', category: 'core' },
    { name: 'english', category: 'core' },
    { name: 'Histoire-Géo', category: 'core' },
    { name: 'physics', category: 'core' },
    { name: 'SVT', category: 'core' },
    { name: 'SES', category: 'core' },
    { name: 'EPS', category: 'core' },
    { name: 'SNT', category: 'core' },
    {
      name: 'LV2',
      category: 'elective',
      courses: [{ name: 'espagnol' }, { name: 'allemand (Mme Vogel)' }],
    },
  ],
  lessons: [
    lesson([1, 1, 2, 'math', '214']),
    lesson([1, 3, 1, 'english', '108']),
    lesson([1, 4, 1, 'SES', '214']),
    lesson([1, 5, 2, 'physics', 'Labo 2'], 'A'),
    lesson([1, 5, 2, 'SVT', 'Labo 1'], 'B'),
    lesson([2, 1, 1, 'french', '214']),
    lesson([2, 2, 2, 'Histoire-Géo', '214']),
    ...parallel(2, 4, 1, 'LV2', {
      espagnol: '110',
      'allemand (Mme Vogel)': '112',
    }),
    lesson([2, 5, 2, 'EPS', 'gymnase']),
    lesson([3, 1, 2, 'french', '214']),
    lesson([3, 3, 1, 'math', '214']),
    lesson([4, 1, 2, 'SVT', 'Labo 1']),
    lesson([4, 3, 1, 'english', '108']),
    ...parallel(4, 4, 1, 'LV2', {
      espagnol: '110',
      'allemand (Mme Vogel)': '112',
    }),
    lesson([4, 5, 1, 'math', '214']),
    lesson([4, 6, 1, 'SNT', 'salle info'], 'B'),
    lesson([5, 1, 1, 'Histoire-Géo', '214']),
    lesson([5, 2, 1, 'SES', '214']),
    lesson([5, 3, 2, 'french', '214']),
    lesson([6, 1, 1, 'english', '108']),
    ...parallel(6, 2, 1, 'LV2', {
      espagnol: '110',
      'allemand (Mme Vogel)': '112',
    }),
    lesson([6, 3, 1, 'math', null], 'A'),
  ],
};
