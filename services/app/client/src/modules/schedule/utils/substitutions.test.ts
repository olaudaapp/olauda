import { describe, expect, it } from 'vitest';
import type { Lesson, Schedule, Substitution } from '@/modules/schedule/types';
import { lessonsOfWeek } from './substitutions';
import { scheduleOfGroup } from './timetables';

function lesson(id: string, extra: Partial<Lesson> = {}): Lesson {
  return {
    id,
    day: 1,
    slot: 1,
    duration: 1,
    room: 'A1',
    isDalton: false,
    ...extra,
  };
}

function sub(
  lessonId: string,
  extra: Partial<Substitution> = {},
): Substitution {
  return {
    id: `sub-${lessonId}`,
    lessonId,
    weekStart: '2024-01-01',
    cancelled: false,
    createdAt: '2024-01-01',
    ...extra,
  };
}

const MONDAY = '2024-01-01';
const everyWeek = (lessons: Lesson[]): Schedule => ({
  ...scheduleOfGroup(null),
  lessons,
});

describe('lessonsOfWeek', () => {
  it('keeps unchanged lessons and their original', () => {
    const [result] = lessonsOfWeek(everyWeek([lesson('a')]), MONDAY, []);
    expect(result?.room).toBe('A1');
    expect(result?._original?.id).toBe('a');
  });

  it('applies the set fields of a change', () => {
    const [result] = lessonsOfWeek(everyWeek([lesson('a')]), MONDAY, [
      sub('a', { room: 'B2', subject: 'Math', cancelled: true }),
    ]);
    expect(result).toMatchObject({
      room: 'B2',
      subject: 'Math',
      isSubstitutedSubject: true,
      cancelled: true,
    });
    expect(result?._original?.room).toBe('A1');
  });

  it('lets the latest of several changes win', () => {
    const [result] = lessonsOfWeek(everyWeek([lesson('a')]), MONDAY, [
      sub('a', { room: 'new', createdAt: '2024-01-02' }),
      sub('a', { room: 'old', createdAt: '2024-01-01' }),
    ]);
    expect(result?.room).toBe('new');
  });

  it('matches a split lesson by its original id and course', () => {
    const lessons = [
      lesson('a_c1', { _originalId: 'a', courseId: 'c1' }),
      lesson('a_c2', { _originalId: 'a', courseId: 'c2' }),
    ];
    const [first, second] = lessonsOfWeek(everyWeek(lessons), MONDAY, [
      sub('a', { courseId: 'c2', room: 'B2' }),
    ]);
    expect(first?.room).toBe('A1');
    expect(second?.room).toBe('B2');
  });

  it('leaves out the lessons of the other of A and B weeks', () => {
    const schedule = everyWeek([
      lesson('every'),
      lesson('a', { abWeek: 'A' }),
      lesson('b', { abWeek: 'B' }),
    ]);
    const ids = (monday: string) =>
      lessonsOfWeek(
        {
          ...schedule,
          timetables: schedule.timetables.map((timetable) => ({
            ...timetable,
            hasAbWeeks: true,
          })),
          abWeeks: [{ from: MONDAY, week: 'A' }],
        },
        monday,
        [],
      ).map(({ id }) => id);

    expect(ids(MONDAY)).toEqual(['every', 'a']);
    expect(ids('2024-01-08')).toEqual(['every', 'b']);
  });

  it('has the lessons of each day as its timetable has them', () => {
    // Another timetable from Wednesday, 3 January on.
    const schedule = everyWeek([
      lesson('monday'),
      lesson('tuesday', { day: 2, validUntil: '2024-01-02' }),
      lesson('moved', { day: 4, slot: 1, validUntil: '2024-01-02' }),
      lesson('moved', { day: 4, slot: 5, validFrom: '2024-01-03' }),
      lesson('friday', { day: 5, validFrom: '2024-01-03' }),
    ]);
    const found = (monday: string, subs: Substitution[] = []) =>
      lessonsOfWeek(schedule, monday, subs).map(({ id, slot }) => [id, slot]);

    expect(found('2023-12-25')).toEqual([
      ['monday', 1],
      ['tuesday', 1],
      ['moved', 1],
    ]);
    expect(found(MONDAY)).toEqual([
      ['monday', 1],
      ['tuesday', 1],
      ['moved', 5],
      ['friday', 1],
    ]);
    expect(found('2024-01-08')).toEqual([
      ['monday', 1],
      ['moved', 5],
      ['friday', 1],
    ]);
  });
});
