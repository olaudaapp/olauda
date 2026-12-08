import { describe, expect, it } from 'vitest';
import type { CourseState } from './courseResolution';
import { dayHasOpenLessons, nextOpenDayIndex } from './setupDays';

const DAYS = [1, 2, 3, 4, 5];

describe('setupDays', () => {
  it('detects days with open course lessons and ignores Dalton or settled lessons', () => {
    const lessons = [
      { day: 1, courseId: null },
      { day: 1, courseId: 'math-1' },
      { day: 2, courseId: 'bio-1' },
    ];
    const states = new Map<string, CourseState>([
      ['math-1', 'picked'],
      ['bio-1', 'open'],
    ]);

    expect(dayHasOpenLessons(lessons, states, 1)).toBe(false);
    expect(dayHasOpenLessons(lessons, states, 2)).toBe(true);
    expect(dayHasOpenLessons(lessons, states, 3)).toBe(false);
  });

  it('stays on the current day while it still has open lessons', () => {
    const lessons = [
      { day: 1, courseId: 'math-1' },
      { day: 2, courseId: 'bio-1' },
    ];
    const states = new Map<string, CourseState>([
      ['math-1', 'open'],
      ['bio-1', 'open'],
    ]);

    expect(nextOpenDayIndex(DAYS, 0, lessons, states)).toBeNull();
  });

  it('advances to the next day with open lessons, wrapping around the week', () => {
    const lessons = [
      { day: 1, courseId: 'eng-1' },
      { day: 3, courseId: 'math-1' },
      { day: 4, courseId: 'bio-1' },
    ];
    const states = new Map<string, CourseState>([
      ['eng-1', 'open'],
      ['math-1', 'picked'],
      ['bio-1', 'picked'],
    ]);

    expect(nextOpenDayIndex(DAYS, 2, lessons, states)).toBe(0);
  });

  it('returns null once every day is settled', () => {
    const lessons = [
      { day: 1, courseId: 'math-1' },
      { day: 2, courseId: 'bio-1' },
    ];
    const states = new Map<string, CourseState>([
      ['math-1', 'picked'],
      ['bio-1', 'implied'],
    ]);

    expect(nextOpenDayIndex(DAYS, 0, lessons, states)).toBeNull();
  });
});
