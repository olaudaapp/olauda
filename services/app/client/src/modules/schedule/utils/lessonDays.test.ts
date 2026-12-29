import { describe, expect, it } from 'vitest';
import type { Lesson, Substitution } from '@/modules/schedule/types';
import { lessonDays } from './lessonDays';
import { scheduleOfGroup } from './timetables';
import { parseIsoDate } from '@/common/utils/isoDate';

const mondayLesson: Lesson = {
  id: 'a',
  day: 1,
  slot: 1,
  duration: 1,
  room: 'A1',
  isDalton: false,
};

const change = (extra: Partial<Substitution>): Substitution => ({
  id: 'sub',
  lessonId: 'a',
  weekStart: '2024-01-08',
  cancelled: false,
  createdAt: '2024-01-01',
  ...extra,
});

const everyWeek = { ...scheduleOfGroup(null), lessons: [mondayLesson] };

describe('lessonDays', () => {
  it('repeats the timetable every week', () => {
    const hasLessons = lessonDays(everyWeek, []);
    expect(hasLessons(parseIsoDate('2024-01-01'))).toBe(true);
    expect(hasLessons(parseIsoDate('2024-01-08'))).toBe(true);
    expect(hasLessons(parseIsoDate('2024-01-09'))).toBe(false);
  });

  it('follows a lesson moved to another day in its week only', () => {
    const hasLessons = lessonDays(everyWeek, [change({ day: 2 })]);
    expect(hasLessons(parseIsoDate('2024-01-08'))).toBe(false);
    expect(hasLessons(parseIsoDate('2024-01-09'))).toBe(true);
    expect(hasLessons(parseIsoDate('2024-01-15'))).toBe(true);
    expect(hasLessons(parseIsoDate('2024-01-16'))).toBe(false);
  });

  it('counts a cancelled lesson, which the day still shows', () => {
    const hasLessons = lessonDays(everyWeek, [change({ cancelled: true })]);
    expect(hasLessons(parseIsoDate('2024-01-08'))).toBe(true);
  });

  it('finds a lesson of only B weeks every other week', () => {
    const hasLessons = lessonDays(
      {
        ...everyWeek,
        timetables: everyWeek.timetables.map((timetable) => ({
          ...timetable,
          hasAbWeeks: true,
        })),
        lessons: [{ ...mondayLesson, abWeek: 'B' }],
        abWeeks: [{ from: '2024-01-01', week: 'A' }],
      },
      [],
    );
    expect(hasLessons(parseIsoDate('2024-01-01'))).toBe(false);
    expect(hasLessons(parseIsoDate('2024-01-08'))).toBe(true);
    expect(hasLessons(parseIsoDate('2024-01-15'))).toBe(false);
  });
});
