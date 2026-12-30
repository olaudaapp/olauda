/*
 * Gemini, answered by rules of thumb: good enough to reach every state of the
 * features built on it. With a key in `dev/.env` the requests go to the real
 * one instead.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import {
  FRENCH_CLASS,
  SCHOOL_CLASS,
  YEAR_GROUP,
} from '../../seed/timetables.mjs';
import { readBody, readJson, sendJson } from './http.mjs';
import { noise } from './noise.mjs';

export const modes = {
  works: 'Works',
  reports: 'Finds uploads doubtful (files a report)',
  blocks: 'Blocks every upload',
  illegible: 'Finds uploads illegible and off topic',
  abWeeks: 'Reads a schedule with A and B weeks',
  slow: 'Slow',
  overloaded: 'Overloaded (503)',
  down: 'Unreachable',
};

const REAL = 'https://generativelanguage.googleapis.com';

const noul = (probability) => ({
  type: 'noul',
  noul: probability,
  confidence: Math.max(probability, 1 - probability),
});
const choice = (value) => ({ type: 'choice', choice: value, confidence: 0.94 });

const textOf = (input) =>
  input
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('\n');

const words = (text) =>
  new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .split(' ')
      .filter((word) => word.length > 1),
  );

/** How much of the shorter title is in the other, from 0 to 1. */
export function likeness(a, b) {
  const [first, second] = [words(a), words(b)];
  const smaller = Math.min(first.size, second.size);
  if (smaller === 0) return 0;
  return [...first].filter((word) => second.has(word)).length / smaller;
}

/** The candidate task that reads most like the new one. */
export function bestMatch(prompt) {
  const tasks = [
    ...prompt.matchAll(
      /^\[(\w+)\].*? subject=(.*?), .*?title="((?:[^"\\]|\\.)*)"/gm,
    ),
  ].map(([, key, subject, title]) => ({ key, subject, title }));
  const draft = tasks.find((task) => task.key === 'new');
  return tasks
    .filter((task) => task.key !== 'new')
    .map((task) => ({
      key: task.key,
      score: likeness(draft?.title ?? '', task.title),
    }))
    .sort((a, b) => b.score - a.score)[0];
}

const SCHEDULE_CHANGE =
  /(f[äa]llt|entf[äa]llt|ausfall|raum|\bfrei\b|kurzstunden|\d\. stunde|findet|cancel|room|no school|annulé|salle|aula)/i;
const URGENT =
  /(!{2,}|\b(heute|morgen|sofort|wichtig|dringend|unbedingt|today|tomorrow|urgent|important)\b)/i;
const NOT_WRITTEN =
  /\b(lernen|lesen|mitbringen|vokabeln|üben|learn|read|bring)\b/i;

function decide(id, { text, input, mode }) {
  const match = bestMatch(text);
  switch (id) {
    case 'policy_violation':
      return noul({ blocks: 0.97, reports: 0.58 }[mode] ?? 0.02);
    case 'rotation':
      return choice('0');
    case 'legibility':
      return {
        type: 'score',
        score: mode === 'illegible' ? 0.6 : 3.6,
        confidence: 0.9,
      };
    case 'school_related':
      return noul(mode === 'illegible' ? 0.06 : 0.96);
    case 'matching_task':
      return choice(match && match.score >= 0.6 ? match.key : 'none');
    case 'is_duplicate':
      return noul(match && match.score >= 0.6 ? 0.93 : 0.08);
    case 'sql_match_is_duplicate':
      return noul(match && match.score >= 0.3 ? 0.9 : 0.1);
    case 'changes_schedule':
      return noul(SCHEDULE_CHANGE.test(text) ? 0.95 : 0.04);
    case 'should_be_important':
      return noul(URGENT.test(text) ? 0.91 : 0.12);
    case 'solvable': {
      const hasFiles = input.some((part) => part.type !== 'text');
      const description = text.length > 160 && !NOT_WRITTEN.test(text);
      return noul(hasFiles || description ? 0.92 : 0.15);
    }
    default:
      return noul(0.5);
  }
}

/** Subjects whose German name does not start like their key. */
const SUBJECT_KEYS = {
  deutsch: 'german',
  englisch: 'english',
  sport: 'pe',
  physik: 'physics',
  chemie: 'chemistry',
  geschichte: 'history',
  kunst: 'art',
};
const WEEKDAYS = [
  'sonntag',
  'montag',
  'dienstag',
  'mittwoch',
  'donnerstag',
  'freitag',
  'samstag',
];

/** The announcement, and the lessons and days of the schedule it comes with. */
function parseAnnouncement(prompt) {
  const subjects = new Map(
    [...prompt.matchAll(/^(l\d+) \| [^|]* \| [^|]* \| ([^|]*) \|/gm)].map(
      ([, key, subject]) => [key, subject.toLowerCase()],
    ),
  );
  const days = [
    ...prompt.matchAll(
      /^(\d{4}-\d\d-\d\d) \w+(?:, (today|tomorrow))?.*?: (.*)$/gm,
    ),
  ].map(([, date, nearness, lessons]) => ({
    date,
    nearness,
    lessons: [...lessons.matchAll(/\b(l\d+)( \(cancelled\))?/g)].map(
      ([, key, cancelled]) => ({
        key,
        subject: subjects.get(key) ?? '',
        isCancelled: !!cancelled,
      }),
    ),
  }));
  const text = JSON.parse(/^# Announcement\n(".*")$/m.exec(prompt)[1]);
  return { text, days };
}

/**
 * What an announcement changes about the schedule it comes with: a subject's
 * lessons of one day, or the whole day.
 */
export function readAnnouncement(prompt) {
  const { text, days } = parseAnnouncement(prompt);
  const said = text.toLowerCase();
  const spoken = said.split(/[^\p{L}]+/u);
  const names = spoken
    .map((word) => SUBJECT_KEYS[word] ?? word)
    .filter((name) => name.length > 1);
  const isAfterAll = /findet.*statt/.test(said);
  const isWholeDay = /\bfrei\b|kurzstunden|\d\. stunde/.test(said);
  const isMeant = ({ subject, isCancelled }) =>
    isWholeDay ||
    (isCancelled === isAfterAll &&
      names.some((name) => subject.startsWith(name.slice(0, 4))));

  const weekday = WEEKDAYS.findIndex((name) => spoken.includes(name));
  const day = days
    .filter(({ date, nearness }) => {
      if (spoken.includes('heute')) return nearness === 'today';
      if (spoken.includes('morgen')) return nearness === 'tomorrow';
      return weekday < 0 || new Date(`${date}T12:00`).getDay() === weekday;
    })
    .find(({ lessons }) => lessons.some(isMeant));

  const answer = {
    lessons: [],
    free_periods: [],
    days_off: [],
    says_more: /mitbring|bringt|denkt|treff/.test(said),
  };
  if (!day) return answer;

  const { date } = day;
  const wholeDay = { first_day: date, last_day: date };
  if (/kurzstunden/.test(said)) return { ...answer, short_days: [wholeDay] };
  const lastPeriod = /(\d+)\. stunde/.exec(said)?.[1];
  if (lastPeriod) {
    const from = Number(lastPeriod) + 1;
    return { ...answer, free_periods: [{ date, from, until: null }] };
  }
  if (isWholeDay) {
    return { ...answer, days_off: [{ ...wholeDay, name: 'Studientag' }] };
  }
  const room = /raum (\w+)/i.exec(text)?.[1] ?? null;
  const change = room ? 'different' : 'cancelled';
  const what = isAfterAll ? 'as_scheduled' : change;
  return {
    ...answer,
    lessons: day.lessons
      .filter(isMeant)
      .map(({ key }) => ({ date, lesson: key, course: null, what, room })),
  };
}

const SOLUTIONS = {
  brief: 'a) S(3 | -4)\nb) x = 1 und x = 5\nc) nach oben geöffnet, weil a > 0',
  standard: `### a) Scheitelpunktform
f(x) = x² - 6x + 5
f(x) = (x² - 6x + 9) - 9 + 5
f(x) = (x - 3)² - 4
Der Scheitelpunkt ist S(3 | -4).

### b) Nullstellen
(x - 3)² - 4 = 0
(x - 3)² = 4
x - 3 = 2 oder x - 3 = -2
Also x = 5 und x = 1.

### c) Öffnung
Die Parabel ist nach oben geöffnet, weil vor dem x² eine positive Zahl steht. Deshalb ist S der tiefste Punkt.`,
};
SOLUTIONS.thorough = `${SOLUTIONS.standard}

### Probe
| x | f(x) |
| --- | --- |
| 1 | 0 |
| 3 | -4 |
| 5 | 0 |

Die Werte passen zu beiden Ergebnissen: Bei 1 und 5 schneidet der Graph die x-Achse, und genau in der Mitte, bei x = 3, liegt der Scheitelpunkt.`;

function lengthOf(instruction = '') {
  return /\((brief|standard|thorough)\)/.exec(instruction)?.[1] ?? 'standard';
}

async function streamSolution(response, instruction) {
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  const send = (event) => response.write(`data: ${JSON.stringify(event)}\n\n`);
  send({ index: 0, event_type: 'step.start', step: { type: 'thought' } });
  await sleep(900);
  send({
    index: 1,
    event_type: 'step.start',
    step: { type: 'model_output', content: [] },
  });
  const pieces = SOLUTIONS[lengthOf(instruction)].match(/[\s\S]{1,14}/g);
  for (const text of pieces) {
    if (response.destroyed) return;
    send({ index: 1, event_type: 'step.delta', delta: { type: 'text', text } });
    await sleep(35);
  }
  send({
    event_type: 'interaction.completed',
    interaction: { status: 'completed' },
  });
  response.end('data: [DONE]\n\n');
}

const clock = (minutes) =>
  [Math.floor(minutes / 60), minutes % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

const line = (...parts) => parts.map((part) => part ?? '').join(' | ');

/** A timetable as the model would read it off a photo. */
export function readTimetable({ config, subjects, lessons }) {
  const codeOf = ({ subject, course, dalton }) =>
    dalton ? 'Dalton' : [subject, course].filter(Boolean).join(' ');

  const [hours, minutes] = config.startTime.split(':').map(Number);
  let start = hours * 60 + minutes;
  const periods = Array.from({ length: config.totalSlots }, (_, index) => {
    const end = start + config.lessonDurationMins;
    const period = line(index + 1, clock(start), clock(end));
    start = end + (config.breaks[index + 1] ?? 0);
    return period;
  });

  return {
    periods,
    lessons: lessons.map((lesson) => {
      const { day, slot, duration, room, abWeek } = lesson;
      const slots = duration > 1 ? `${slot}-${slot + duration - 1}` : slot;
      return line(day, slots, codeOf(lesson), room, abWeek);
    }),
    subjects: [
      ...subjects.map(({ name, category, courses = [] }) => ({
        name,
        category,
        code: courses.length > 0 ? null : name,
        courses: courses.map((course) =>
          line(
            codeOf({ subject: name, course: course.name }),
            course.name,
            course.type,
          ),
        ),
      })),
      { name: 'dalton', category: 'optional', code: 'Dalton', courses: [] },
    ],
  };
}

function pickTimetable(instruction, mode) {
  if (mode === 'abWeeks') return FRENCH_CLASS;
  return /upper secondary/.test(instruction) ? YEAR_GROUP : SCHOOL_CLASS;
}

const DRAFT_TITLES = [
  'AB Lineare Funktionen Nr. 1-4',
  'Arbeitsblatt Zellteilung',
  'Tafelbild Weimarer Republik',
  'Übungen simple past S. 63',
];

function draftFiles(prompt, input, properties) {
  const files = input.filter((part) => part.type !== 'text').length;
  const numbered = (value) =>
    Array.from({ length: files }, (_, i) => ({ file: i + 1, ...value }));
  const today = /Today is (\d{4}-\d{2}-\d{2})/.exec(prompt)?.[1];
  const inAWeek = new Date(Date.parse(today ?? new Date()) + 7 * 86_400_000);
  const pick = Math.floor(noise(prompt.length, files) * DRAFT_TITLES.length);
  const isTask = 'due_date' in properties;
  return {
    files: numbered({ policy: 'safe' }),
    title: DRAFT_TITLES[pick],
    subject_key: /subject_key=(s\d+)/.exec(prompt)?.[1] ?? null,
    course_key: null,
    turns: numbered({ degrees: 0 }),
    ...('topic' in properties && { topic: 'Wiederholung' }),
    ...(isTask && {
      task_type: 'length_mins' in properties ? 'test' : 'homework',
      due_date: inAWeek.toISOString().slice(0, 10),
      time_minutes: null,
      period: null,
    }),
    ...('length_mins' in properties && {
      latest_date: null,
      in_lessons: false,
      length_mins: 45,
    }),
  };
}

function answerTo(text, body, properties, mode) {
  if ('free_periods' in properties) return readAnnouncement(text);
  if ('periods' in properties) {
    return readTimetable(pickTimetable(body.system_instruction, mode));
  }
  return draftFiles(text, body.input, properties);
}

async function forward(request, response, url, path, key) {
  const upstream = await fetch(`${REAL}${path}${url.search}`, {
    method: request.method,
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': key,
      'api-revision': request.headers['api-revision'] ?? '',
      accept: request.headers.accept ?? '*/*',
    },
    body: await readBody(request),
  });
  response.writeHead(upstream.status, {
    'content-type': upstream.headers.get('content-type') ?? 'application/json',
  });
  for await (const chunk of upstream.body) response.write(chunk);
  response.end();
}

export async function handle({ request, response, url, path, mode, realKeys }) {
  if (realKeys.GEMINI_API_KEY) {
    return forward(request, response, url, path, realKeys.GEMINI_API_KEY);
  }
  if (mode === 'overloaded') {
    return sendJson(response, 503, { error: { message: 'Overloaded' } });
  }

  const body = await readJson(request);
  const text = textOf(body.input);
  if (path === '/v1beta/decisions') {
    const answers = Object.fromEntries(
      Object.keys(body.questions).map((id) => [
        id,
        decide(id, { text, input: body.input, mode }),
      ]),
    );
    return sendJson(response, 200, { answers });
  }
  if (path !== '/v1beta/interactions') {
    return sendJson(response, 404, { error: { message: 'Not found' } });
  }
  if (body.stream) return streamSolution(response, body.system_instruction);

  // As long as the real one takes, so progress states can be seen.
  await sleep(2_500);
  const properties = body.response_format.schema.properties;
  const answer = answerTo(text, body, properties, mode);
  return sendJson(response, 200, {
    steps: [
      {
        type: 'model_output',
        content: [{ type: 'text', text: JSON.stringify(answer) }],
      },
    ],
  });
}
