import assert from 'node:assert/strict';
import { it } from 'node:test';
import { bestMatch, readTimetable } from '../../backend/outside/gemini.mjs';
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

it('reads every lesson of a timetable with its course', () => {
  const { lessons, subjects } = readTimetable(YEAR_GROUP);
  const courses = new Set(subjects.flatMap((s) => s.courses.map((c) => c.key)));
  assert.equal(lessons.length, YEAR_GROUP.lessons.length);
  for (const lesson of lessons) {
    assert.ok(lesson.is_dalton || courses.has(lesson.course_key));
  }
});

it('reads which lessons take place only in A or only in B weeks', () => {
  const { lessons } = readTimetable(FRENCH_CLASS);
  assert.deepEqual(
    [...new Set(lessons.map((lesson) => lesson.ab_week))].sort(),
    ['A', 'B', null],
  );
});
