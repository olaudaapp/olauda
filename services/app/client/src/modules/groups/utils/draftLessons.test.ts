import { describe, expect, it } from 'vitest';
import type { Lesson } from '@/modules/schedule/types';
import {
  lessonsAt,
  missingSubjectNames,
  sameLesson,
  withSubjectIds,
} from './draftLessons';

const lesson = (fields: Partial<Lesson>): Lesson => ({
  id: 'a',
  day: 1,
  slot: 1,
  duration: 1,
  isDalton: false,
  ...fields,
});

const math = { id: 'math-id', name: 'math' };

describe('sameLesson', () => {
  it('takes an empty field and a missing one for the same', () => {
    expect(sameLesson(lesson({ room: null }), lesson({}))).toBe(true);
  });

  it('tells another room or length apart', () => {
    expect(sameLesson(lesson({ room: 'A1' }), lesson({}))).toBe(false);
    expect(sameLesson(lesson({ duration: 2 }), lesson({}))).toBe(false);
  });

  it('tells a lesson of every week and one of only A weeks apart', () => {
    expect(sameLesson(lesson({ abWeek: 'A' }), lesson({}))).toBe(false);
  });
});

describe('lessonsAt', () => {
  it('finds every lesson that fills the period, also one that began before', () => {
    const double = lesson({ id: 'double', slot: 2, duration: 2 });
    const single = lesson({ id: 'single', slot: 3 });
    const others = [
      lesson({ id: 'before', slot: 1 }),
      lesson({ id: 'after', slot: 4 }),
      lesson({ id: 'other day', slot: 3, day: 2 }),
    ];
    expect(lessonsAt([double, single, ...others], { day: 1, slot: 3 })).toEqual(
      [double, single],
    );
  });
});

describe('missingSubjectNames', () => {
  it('names every subject the group does not have yet once', () => {
    const lessons = [
      lesson({ subjectName: 'Robotics' }),
      lesson({ subjectName: 'robotics' }),
      lesson({ subjectName: 'Math' }),
      lesson({ subjectId: 'art-id', subjectName: 'art' }),
      lesson({ isDalton: true }),
    ];
    expect(missingSubjectNames(lessons, [math])).toEqual(['Robotics']);
  });

  it('does not bring back a deleted subject an earlier timetable names', () => {
    const latin = lesson({ id: 'former', subjectName: 'Latin' });
    const moved = { ...latin, room: 'A1' };
    expect(missingSubjectNames([moved], [math], [latin])).toEqual([]);
    expect(withSubjectIds([moved], [math], [latin])).toEqual([moved]);

    const chosenAnew = { ...latin, subjectName: 'Greek' };
    expect(missingSubjectNames([chosenAnew], [math], [latin])).toEqual([
      'Greek',
    ]);
  });
});

describe('withSubjectIds', () => {
  it('links lessons to the subjects they name and leaves the others alone', () => {
    const linked = lesson({ subjectId: 'art-id', subjectName: 'art' });
    const dalton = lesson({ isDalton: true });
    expect(
      withSubjectIds([lesson({ subjectName: 'Math' }), linked, dalton], [math]),
    ).toEqual([
      lesson({ subjectName: 'Math', subjectId: 'math-id' }),
      linked,
      dalton,
    ]);
  });
});
