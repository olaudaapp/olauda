import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
  bestMatch,
  readAnnouncement,
  readTimetable,
} from '../../backend/outside/gemini.mjs';
import { FRENCH_CLASS, YEAR_GROUP } from '../../seed/timetables.mjs';

const line = (key, title) =>
  `[${key}] category=assignment, type=homework, subject=math, course=all, due=2026-11-20, title="${title}", description=""`;

it('finds the task a classmate already added', () => {
  const prompt = [
    line('new', 'mathe s.84 3 und 5'),
    line('c0', 'Arbeitsheft S. 12'),
    line('c1', 'Mathe S. 84 Nr. 3a-d + 5'),
  ].join('\n');
  assert.equal(bestMatch(prompt).key, 'c1');
});

const partsOf = (text) => text.split('|').map((part) => part.trim());

it('reads every lesson of a timetable with its course', () => {
  const { lessons, subjects } = readTimetable(YEAR_GROUP);
  const codes = new Set(
    subjects.flatMap(({ code, courses }) => [
      code,
      ...courses.map((course) => partsOf(course)[0]),
    ]),
  );
  assert.equal(lessons.length, YEAR_GROUP.lessons.length);
  for (const lesson of lessons) assert.ok(codes.has(partsOf(lesson)[2]));
});

it('reads when the periods start and end', () => {
  const { periods } = readTimetable(YEAR_GROUP);
  assert.deepEqual(periods.slice(0, 3), [
    '1 | 08:00 | 08:45',
    '2 | 08:45 | 09:30',
    '3 | 09:50 | 10:35',
  ]);
});

it('reads which lessons take place only in A or only in B weeks', () => {
  const { lessons } = readTimetable(FRENCH_CLASS);
  assert.deepEqual(
    [...new Set(lessons.map((lesson) => partsOf(lesson)[4]))].sort(),
    ['', 'A', 'B'],
  );
});

const SCHEDULE = `Now it is Monday, 2026-11-23, 09:45.

# Lessons
key | periods | time | subject | course | room
## Tuesday
l1 | 1-2 | 08:00-09:30 | math |  | A1
l2 | 3 | 09:50-10:35 | german |  | A1

# Days
2026-11-23 Monday, today: no lessons
2026-11-24 Tuesday, tomorrow: l1, l2 (cancelled)
2026-12-01 Tuesday: l1, l2
`;

it('finds what an announcement changes about the schedule', () => {
  const read = (text) =>
    readAnnouncement(`${SCHEDULE}\n# Announcement\n${JSON.stringify(text)}\n`);

  const cancelled = read('Mathe fällt morgen aus');
  assert.deepEqual(
    cancelled.lessons.map(({ date, lesson, what }) => [date, lesson, what]),
    [['2026-11-24', 'l1', 'cancelled']],
  );
  assert.equal(read('Deutsch ist Dienstag in Raum 204').lessons[0].room, '204');
  assert.deepEqual(read('Mathe fällt Freitag aus').days_off, []);
  assert.equal(
    read('Dienstag Schluss nach der 2. Stunde').free_periods[0].from,
    3,
  );
  assert.equal(read('Morgen ist frei').days_off[0].first_day, '2026-11-24');
  assert.deepEqual(read('Bringt morgen Geld mit').lessons, []);

  // One that is cancelled already leaves the next one.
  assert.equal(read('Deutsch fällt aus').lessons[0].date, '2026-12-01');
  const afterAll = read('Deutsch findet morgen doch statt');
  assert.equal(afterAll.lessons[0].what, 'as_scheduled');
});
