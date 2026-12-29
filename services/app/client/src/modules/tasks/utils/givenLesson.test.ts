import { describe, expect, it } from 'vitest';
import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import { parseIsoDate } from '@/common/utils/isoDate';
import { weekdayOf } from '@/modules/schedule/utils/weekday';
import { lessonThatGave } from './givenLesson';

const config: ScheduleConfig = {
  startTime: '08:00',
  totalSlots: 8,
  lessonDurationMins: 45,
  breaks: {},
  dayBreaks: {},
};

const lesson = (day: number, slot: number, overrides: Partial<Lesson> = {}) =>
  ({
    id: `${day}-${slot}`,
    day,
    slot,
    duration: 1,
    subjectId: 'math',
    courseId: null,
    isDalton: false,
    ...overrides,
  }) as Lesson;

// Math on Monday and Thursday; December 21, 2026 is a Monday.
const timetable = [lesson(1, 1), lesson(1, 3), lesson(4, 2)];

const gaveTask = (
  createdAt: string,
  {
    lessons = timetable,
    courseId = null,
    subjectId = 'math',
  }: {
    lessons?: Lesson[];
    courseId?: string | null;
    subjectId?: string | null;
  } = {},
) => {
  const gave = lessonThatGave(
    { subjectId, courseId, createdAt },
    {
      lessonsOn: (date) => {
        const day = weekdayOf(parseIsoDate(date));
        return lessons.filter((lesson) => lesson.day === day);
      },
      timesOn: () => config,
      courses: [],
      timeZone: 'Europe/Berlin',
    },
  );
  return gave && [gave.date, gave.lesson.slot];
};

describe('lessonThatGave', () => {
  it('is the last lesson of the subject to have begun by then', () => {
    // 09:00 in Berlin, between the two.
    expect(gaveTask('2026-12-21T08:00:00Z')).toEqual(['2026-12-21', 1]);
    expect(gaveTask('2026-12-21T17:00:00Z')).toEqual(['2026-12-21', 3]);
  });

  it('reaches back to it days later, until the next one', () => {
    expect(gaveTask('2026-12-23T19:00:00Z')).toEqual(['2026-12-21', 3]);
    expect(gaveTask('2026-12-24T05:00:00Z')).toEqual(['2026-12-21', 3]);
    expect(gaveTask('2026-12-24T08:00:00Z')).toEqual(['2026-12-24', 2]);
  });

  it('goes by the day in the time zone of the group', () => {
    // Already Monday in Berlin, before school.
    expect(gaveTask('2026-12-20T23:30:00Z')).toEqual(['2026-12-17', 2]);
  });

  it('leaves out lessons that did not take place for the subject', () => {
    const lessons = [
      lesson(1, 1),
      lesson(1, 3, { cancelled: true }),
      lesson(1, 4, { isSubstitutedSubject: true }),
      lesson(1, 5, { isDalton: true }),
    ];
    expect(gaveTask('2026-12-21T17:00:00Z', { lessons })).toEqual([
      '2026-12-21',
      1,
    ]);
  });

  it('keeps parallel courses apart', () => {
    const lessons = [
      lesson(1, 1, { courseId: 'a' }),
      lesson(1, 3, { courseId: 'b' }),
    ];
    expect(
      gaveTask('2026-12-21T17:00:00Z', { lessons, courseId: 'a' }),
    ).toEqual(['2026-12-21', 1]);
  });

  it('knows none for a task without a subject or lessons in two weeks', () => {
    expect(gaveTask('2026-12-21T17:00:00Z', { subjectId: null })).toBeNull();
    expect(gaveTask('2026-12-21T17:00:00Z', { lessons: [] })).toBeNull();
  });
});
