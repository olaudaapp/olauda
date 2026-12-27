import { describe, expect, it } from 'vitest';
import type { Lesson, Substitution } from '@/modules/schedule/types';
import { lessonDays } from './lessonDays';
import { parseIsoDate } from './weekday';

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

describe('lessonDays', () => {
  it('repeats the timetable every week', () => {
    const hasLessons = lessonDays([mondayLesson], []);
    expect(hasLessons(parseIsoDate('2024-01-01'))).toBe(true);
    expect(hasLessons(parseIsoDate('2024-01-08'))).toBe(true);
    expect(hasLessons(parseIsoDate('2024-01-09'))).toBe(false);
  });

  it('follows a lesson moved to another day in its week only', () => {
    const hasLessons = lessonDays([mondayLesson], [change({ day: 2 })]);
    expect(hasLessons(parseIsoDate('2024-01-08'))).toBe(false);
    expect(hasLessons(parseIsoDate('2024-01-09'))).toBe(true);
    expect(hasLessons(parseIsoDate('2024-01-15'))).toBe(true);
    expect(hasLessons(parseIsoDate('2024-01-16'))).toBe(false);
  });

  it('counts a cancelled lesson, which the day still shows', () => {
    const hasLessons = lessonDays(
      [mondayLesson],
      [change({ cancelled: true })],
    );
    expect(hasLessons(parseIsoDate('2024-01-08'))).toBe(true);
  });
});
