import { describe, expect, it } from 'vitest';
import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import { daySlots, freeTimeAfter } from './cancelledLessons';
import { groupOverlappingLessons } from './lesson';

const config: ScheduleConfig = {
  startTime: '08:00',
  totalSlots: 8,
  lessonDurationMins: 45,
  breaks: { 2: 20 },
  dayBreaks: {},
};

const lesson = (
  slot: number,
  duration = 1,
  change: Partial<Lesson> = {},
): Lesson => ({
  id: `${slot}-${change.courseId ?? ''}`,
  day: 1,
  slot,
  duration,
  isDalton: false,
  ...change,
});
const cancelled = (slot: number, duration = 1, change: Partial<Lesson> = {}) =>
  lesson(slot, duration, { cancelled: true, ...change });

const at = (hours: number, minutes: number) => hours * 60 + minutes;

describe('free time after a cancelled lesson', () => {
  const freeUntil = (first: Lesson, others: Lesson[], knowsCourses = true) =>
    freeTimeAfter(first, [first, ...others], config, knowsCourses)?.until ??
    null;

  it('lasts until the next lesson, a break before it included', () => {
    expect(freeUntil(cancelled(1, 2), [lesson(3)])).toBe(at(9, 50));
  });

  it('runs on over free slots and other cancelled lessons', () => {
    expect(freeUntil(cancelled(3), [cancelled(4), lesson(6)])).toBe(at(12, 5));
  });

  it('has no end when no lesson follows', () => {
    expect(freeUntil(cancelled(4), [lesson(1), cancelled(5)])).toBeNull();
  });

  it('is none for a course the member does not take', () => {
    expect(
      freeUntil(cancelled(3, 1, { outsideCourseSelection: true }), [lesson(4)]),
    ).toBeNull();
  });

  it('ignores later lessons of courses the member does not take', () => {
    expect(
      freeUntil(cancelled(3), [
        lesson(4, 1, { outsideCourseSelection: true }),
        lesson(5),
      ]),
    ).toBe(at(11, 20));
  });

  it('is none while the member attends another lesson at the same time', () => {
    const parallel = lesson(3, 1, { courseId: 'other' });
    expect(freeUntil(cancelled(3), [parallel, lesson(5)])).toBeNull();
    expect(freeUntil(cancelled(3), [parallel, lesson(5)], false)).toBe(
      at(11, 20),
    );
  });

  it('ends with the start of school when no lesson comes before it', () => {
    const isBeforeSchool = (first: Lesson, others: Lesson[]) =>
      freeTimeAfter(first, [first, ...others], config, false)?.isBeforeSchool;
    expect(isBeforeSchool(cancelled(2), [cancelled(1), lesson(3)])).toBe(true);
    expect(isBeforeSchool(cancelled(2), [lesson(1), lesson(3)])).toBe(false);
    expect(
      isBeforeSchool(cancelled(1), [
        lesson(1, 1, { courseId: 'other' }),
        lesson(2),
      ]),
    ).toBe(false);
  });
});

describe('the slots a day needs rows for', () => {
  const slots = (...lessons: Lesson[]) =>
    daySlots(groupOverlappingLessons(lessons));

  it('end with the last lesson, before the cancelled ones after it', () => {
    expect(slots(lesson(1), cancelled(2), lesson(3), cancelled(5, 2))).toEqual({
      firstSlot: 1,
      lastSlot: 3,
      cancelledCells: [{ firstSlot: 5, lastSlot: 6 }],
    });
  });

  it('begin with the first lesson, after the cancelled ones before it', () => {
    expect(slots(cancelled(1, 2), lesson(4), cancelled(5))).toEqual({
      firstSlot: 4,
      lastSlot: 4,
      cancelledCells: [
        { firstSlot: 1, lastSlot: 2 },
        { firstSlot: 5, lastSlot: 5 },
      ],
    });
  });

  it('begin with the day when it only starts late', () => {
    expect(slots(lesson(3))).toEqual({
      firstSlot: 1,
      lastSlot: 3,
      cancelledCells: [],
    });
  });

  it('include a cell in which another course takes place', () => {
    expect(
      slots(lesson(1), cancelled(2, 2), lesson(2, 1, { courseId: 'other' })),
    ).toEqual({ firstSlot: 1, lastSlot: 3, cancelledCells: [] });
  });

  it('are none on a day with nothing but cancelled lessons', () => {
    expect(slots(cancelled(1), cancelled(2, 2))).toEqual({
      firstSlot: 1,
      lastSlot: 0,
      cancelledCells: [
        { firstSlot: 1, lastSlot: 1 },
        { firstSlot: 2, lastSlot: 3 },
      ],
    });
  });
});
