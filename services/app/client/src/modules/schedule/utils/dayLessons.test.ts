import { describe, expect, it } from 'vitest';
import type { Lesson } from '@/modules/schedule/types';
import { groupOverlappingLessons } from '@/modules/schedule/utils/lesson';
import { dayLessonRows } from './dayLessons';

const lesson = (id: string, slot: number, overrides: Partial<Lesson> = {}) =>
  ({
    id,
    day: 1,
    slot,
    duration: 1,
    subjectId: id,
    courseId: null,
    isDalton: false,
    room: 'A101',
    ...overrides,
  }) as Lesson;

const rowsOf = (lessons: Lesson[], courseIds: string[] = []) =>
  dayLessonRows(groupOverlappingLessons(lessons), 1, new Set(courseIds)).map(
    ({ firstSlot, lastSlot, lessons }) => [
      firstSlot,
      lastSlot,
      lessons.map(({ id }) => id),
    ],
  );

describe('dayLessonRows', () => {
  it('reads lessons in a row of the same subject and room as one', () => {
    expect(
      rowsOf([
        lesson('a', 1, { subjectId: 'math' }),
        lesson('b', 2, { subjectId: 'math' }),
        lesson('c', 3, { subjectId: 'math', room: 'B2' }),
        lesson('d', 5, { subjectId: 'math', room: 'B2' }),
      ]),
    ).toEqual([
      [1, 2, ['a']],
      [3, 3, ['c']],
      [5, 5, ['d']],
    ]);
  });

  it('keeps a cancelled period apart from the one that takes place', () => {
    expect(
      rowsOf([
        lesson('a', 1, { subjectId: 'math', cancelled: true }),
        lesson('b', 2, { subjectId: 'math' }),
      ]),
    ).toHaveLength(2);
  });

  it('shows the own course of parallel lessons', () => {
    const parallel = [
      lesson('a', 1, { courseId: 'other' }),
      lesson('b', 1, { courseId: 'own' }),
    ];
    expect(rowsOf(parallel, ['own'])).toEqual([[1, 1, ['b']]]);
    expect(rowsOf(parallel)).toEqual([[1, 1, ['a', 'b']]]);
  });

  it('leaves out other days and lessons the member does not attend', () => {
    expect(
      rowsOf([
        lesson('a', 1, { outsideCourseSelection: true }),
        lesson('b', 2, { day: 2 }),
      ]),
    ).toEqual([]);
  });
});
