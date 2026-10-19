import { describe, expect, it } from 'vitest';
import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import { daltonTimeAt } from './daltonTime';

// Slot 1 runs 08:00-08:45, slot 2 08:45-09:30, a break, slot 3 09:45-10:30.
const config: ScheduleConfig = {
  startTime: '08:00',
  totalSlots: 8,
  lessonDurationMins: 45,
  breaks: { 2: 15 },
  dayBreaks: {},
};

function lesson(
  id: string,
  day: number,
  slot: number,
  extra: Partial<Lesson> = {},
): Lesson {
  return { id, day, slot, duration: 1, isDalton: false, ...extra };
}

const dalton = (id: string, day: number, slot: number, extra = {}) =>
  lesson(id, day, slot, { isDalton: true, ...extra });

/** 2024-01-01 is a Monday. */
function at(day: number, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(2024, 0, day, hours, minutes);
}

const noCourses = new Set<string>();

describe('daltonTimeAt', () => {
  it('starts five minutes before Dalton and lasts until its end', () => {
    const lessons = [dalton('d', 1, 2)];
    expect(daltonTimeAt(lessons, config, noCourses, at(1, '08:39'))).toBeNull();
    expect(
      daltonTimeAt(lessons, config, noCourses, at(1, '08:40')),
    ).toMatchObject({
      firstSlot: 2,
      start: 8 * 60 + 45,
      end: 9 * 60 + 30,
      hasStarted: false,
      minutesLeft: 5,
    });
    expect(
      daltonTimeAt(lessons, config, noCourses, at(1, '09:29')),
    ).toMatchObject({ hasStarted: true, minutesLeft: 1 });
    expect(daltonTimeAt(lessons, config, noCourses, at(1, '09:30'))).toBeNull();
  });

  it('only looks at today', () => {
    const lessons = [dalton('d', 2, 1)];
    expect(daltonTimeAt(lessons, config, noCourses, at(1, '08:00'))).toBeNull();
  });

  it('spans consecutive Dalton lessons and the break between them', () => {
    const lessons = [dalton('d3', 1, 3), dalton('d2', 1, 2)];
    expect(
      daltonTimeAt(lessons, config, noCourses, at(1, '09:35')),
    ).toMatchObject({ firstSlot: 2, lastSlot: 3, end: 10 * 60 + 30 });
  });

  it('skips cancelled Dalton', () => {
    const lessons = [dalton('d', 1, 1, { cancelled: true })];
    expect(daltonTimeAt(lessons, config, noCourses, at(1, '08:10'))).toBeNull();
  });

  it('follows a change of the subject to or from Dalton', () => {
    const toMath = dalton('d', 1, 1, {
      isSubstitutedSubject: true,
      subject: 'math',
    });
    const toDalton = lesson('m', 1, 1, {
      isSubstitutedSubject: true,
      subject: 'dalton',
    });
    expect(
      daltonTimeAt([toMath], config, noCourses, at(1, '08:10')),
    ).toBeNull();
    expect(
      daltonTimeAt([toDalton], config, noCourses, at(1, '08:10')),
    ).not.toBeNull();
  });

  describe('with a lesson at the same time', () => {
    const lessons = [
      dalton('d', 1, 1),
      lesson('course', 1, 1, { courseId: 'c1' }),
    ];

    it('leaves Dalton out for one of the own courses', () => {
      expect(
        daltonTimeAt(lessons, config, new Set(['c1']), at(1, '08:10')),
      ).toBeNull();
    });

    it('keeps Dalton when that lesson is cancelled', () => {
      const cancelled = [
        dalton('d', 1, 1),
        lesson('course', 1, 1, { courseId: 'c1', cancelled: true }),
      ];
      expect(
        daltonTimeAt(cancelled, config, new Set(['c1']), at(1, '08:10')),
      ).not.toBeNull();
    });

    it('keeps Dalton for a course the member does not take', () => {
      expect(
        daltonTimeAt(lessons, config, new Set(['c2']), at(1, '08:10')),
      ).not.toBeNull();
    });

    it('keeps Dalton for a lesson of no particular course', () => {
      const groupLesson = [dalton('d', 1, 1), lesson('math', 1, 1)];
      expect(
        daltonTimeAt(groupLesson, config, new Set(['c1']), at(1, '08:10')),
      ).not.toBeNull();
    });

    it('still shows the Dalton lessons the course leaves free', () => {
      const partly = [
        dalton('d1', 1, 1),
        dalton('d2', 1, 2),
        lesson('course', 1, 1, { courseId: 'c1' }),
      ];
      expect(
        daltonTimeAt(partly, config, new Set(['c1']), at(1, '08:10')),
      ).toBeNull();
      expect(
        daltonTimeAt(partly, config, new Set(['c1']), at(1, '08:40')),
      ).toMatchObject({ firstSlot: 2 });
    });
  });
});
