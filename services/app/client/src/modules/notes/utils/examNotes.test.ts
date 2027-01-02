import { describe, expect, it } from 'vitest';
import type { Task } from '@/modules/tasks/types';
import {
  dayOfExamBefore,
  examDays,
  examsOfCourse,
  notesBetween,
  notesByExam,
} from './examNotes';

const BERLIN = 'Europe/Berlin';

type Exam = Parameters<typeof dayOfExamBefore>[0];

function exam(day: string, change: Partial<Task> = {}): Exam {
  return {
    type: 'written_exam',
    subjectId: 'math',
    subjectName: 'math',
    courseId: 'gk1',
    takesCourse: true,
    dueDate: `${day}T22:59:00Z`,
    private: false,
    ...change,
  };
}

const before = (next: Exam, ...earlier: Exam[]) =>
  dayOfExamBefore(next, examsOfCourse([next, ...earlier], next), BERLIN);

describe('examDays', () => {
  it('reads the days in the group’s time zone', () => {
    expect(examDays({ dueDate: '2026-12-01T23:30:00Z' }, BERLIN)).toEqual({
      first: '2026-12-02',
      last: '2026-12-02',
    });
  });

  it('ends with the last day of an exam taken in turns', () => {
    const individualDates = { latestDate: '2026-12-11', inLessons: true };
    expect(
      examDays({ dueDate: '2026-12-07T22:59:00Z', individualDates }, BERLIN),
    ).toEqual({ first: '2026-12-07', last: '2026-12-11' });
  });
});

describe('dayOfExamBefore', () => {
  const next = exam('2026-12-14');

  it('finds the latest one before, and none after', () => {
    expect(
      before(next, exam('2026-10-01'), exam('2026-11-05'), exam('2027-01-20')),
    ).toBe('2026-11-05');
    expect(before(next)).toBeUndefined();
  });

  it('starts after the last day of one taken in turns', () => {
    const turns = exam('2026-11-02', {
      type: 'oral_exam',
      individualDates: { latestDate: '2026-11-06', inLessons: true },
    });
    expect(before(exam('2026-12-14', { type: 'oral_exam' }), turns)).toBe(
      '2026-11-06',
    );
  });

  it('passes over a test before a written exam, but not before a test', () => {
    const written = exam('2026-11-05');
    const test = exam('2026-11-25', { type: 'test' });
    expect(before(next, written, test)).toBe('2026-11-05');

    const nextTest = exam('2026-12-14', { type: 'test' });
    expect(before(nextTest, written, test)).toBe('2026-11-25');
    expect(before(nextTest, written)).toBe('2026-11-05');
  });

  it('counts no exam whose type nobody gave', () => {
    const untyped = exam('2026-11-25', { type: null });
    expect(before(next, untyped)).toBeUndefined();
    expect(before(exam('2026-12-14', { type: null }), untyped)).toBeUndefined();
  });

  it('passes over one that only the member has', () => {
    const makeUp = exam('2026-11-25', { private: true });
    expect(before(next, exam('2026-11-05'), makeUp)).toBe('2026-11-05');
    expect(before(next, makeUp)).toBeUndefined();
  });

  it('keeps to the course', () => {
    expect(
      before(
        next,
        exam('2026-11-05', { subjectId: 'art' }),
        exam('2026-11-10', { courseId: 'gk2', takesCourse: false }),
      ),
    ).toBeUndefined();
    // For everyone who has the subject, so for this course, too.
    expect(before(next, exam('2026-11-05', { courseId: null }))).toBe(
      '2026-11-05',
    );
  });

  it('takes the member’s own course where the exam names none', () => {
    const forAll = exam('2026-12-14', { courseId: null });
    expect(
      before(
        forAll,
        exam('2026-11-05'),
        exam('2026-11-10', { courseId: 'gk2', takesCourse: false }),
      ),
    ).toBe('2026-11-05');
  });

  it('compares subjects typed in by hand by their name', () => {
    const typed = { subjectId: null, courseId: null };
    const chess = exam('2026-12-14', { ...typed, subjectName: 'Chess' });
    expect(
      before(
        chess,
        exam('2026-11-05', { ...typed, subjectName: 'chess' }),
        exam('2026-11-10', { ...typed, subjectName: 'Choir' }),
      ),
    ).toBe('2026-11-05');
  });
});

describe('notesBetween', () => {
  const notes = [
    {
      id: 'after',
      lessonDate: '2026-12-15',
      createdAt: '2026-12-15T10:00:00Z',
    },
    { id: 'exam', lessonDate: '2026-12-14', createdAt: '2026-12-14T10:00:00Z' },
    // About no lesson, so the day it was written counts.
    { id: 'theater', createdAt: '2026-12-10T10:00:00Z' },
    {
      id: 'first',
      lessonDate: '2026-11-05',
      createdAt: '2026-11-20T10:00:00Z',
    },
    { id: 'old', lessonDate: '2026-11-04', createdAt: '2026-11-20T10:00:00Z' },
  ];
  const ids = (from?: string) =>
    notesBetween(notes, from, '2026-12-14').map(({ id }) => id);

  it('takes both days along, and the day of a note without a lesson', () => {
    expect(ids('2026-11-05')).toEqual(['exam', 'theater', 'first']);
  });

  it('goes all the way back without a first day', () => {
    expect(ids()).toEqual(['exam', 'theater', 'first', 'old']);
  });
});

describe('notesByExam', () => {
  const TODAY = '2026-12-14';
  const noteOn = (day: string) => ({
    lessonDate: day,
    createdAt: `${day}T10:00:00Z`,
  });
  const notes = [
    noteOn('2026-12-11'),
    noteOn('2026-12-02'),
    noteOn('2026-11-17'),
    noteOn('2026-11-03'),
    noteOn('2026-10-06'),
  ];
  /** The days of the notes for each exam. */
  const narrowed = (exams: Exam[], from = notes) =>
    Object.fromEntries(
      Object.entries(notesByExam(from, exams, BERLIN, TODAY)).map(
        ([near, own]) => [near, own.map(({ lessonDate }) => lessonDate)],
      ),
    );

  it('parts the notes at the last exam, whose own start at the one before', () => {
    expect(
      narrowed([
        exam('2026-12-18'),
        exam('2026-10-28'),
        exam('2026-11-20'),
        exam('2027-01-20'),
      ]),
    ).toEqual({
      next: ['2026-12-11', '2026-12-02'],
      last: ['2026-11-17', '2026-11-03'],
    });
  });

  it('has notes for the next exam also before anyone added it', () => {
    const { next } = narrowed([exam('2026-11-20')]);
    expect(next).toEqual(['2026-12-11', '2026-12-02']);
  });

  it('parts nothing at an exam that only the member had', () => {
    const makeUp = exam('2026-12-08', { private: true });
    expect(narrowed([exam('2026-11-20'), makeUp]).next).toEqual([
      '2026-12-11',
      '2026-12-02',
    ]);
  });

  it('counts an exam of today as the next one', () => {
    expect(narrowed([exam('2026-11-20'), exam(TODAY)]).last).toEqual([
      '2026-11-17',
      '2026-11-03',
      '2026-10-06',
    ]);
  });

  it('passes over tests, unless the next one is a test or there are no others', () => {
    const test = exam('2026-12-04', { type: 'test' });
    const written = exam('2026-11-20');
    const since = (...exams: Exam[]) => narrowed(exams).next?.at(-1);
    expect(since(written, test)).toBe('2026-12-02');
    expect(since(written, test, exam('2026-12-18'))).toBe('2026-12-02');
    expect(since(written, test, exam('2026-12-16', { type: 'test' }))).toBe(
      '2026-12-11',
    );
    expect(since(test)).toBe('2026-12-11');
  });

  it('narrows nothing without an exam before or notes from before it', () => {
    expect(narrowed([])).toEqual({});
    expect(narrowed([exam('2026-12-18')])).toEqual({});
    expect(narrowed([exam('2026-11-20')], [])).toEqual({});
    expect(narrowed([exam('2026-11-20')], notes.slice(0, 2))).toEqual({});
  });

  it('keeps the next exam without notes, but not the last one', () => {
    expect(narrowed([exam('2026-12-12')])).toMatchObject({ next: [] });
    expect(narrowed([exam('2026-12-12'), exam('2026-12-11')])).toEqual({
      next: [],
      last: ['2026-12-11'],
    });
    expect(narrowed([exam('2026-12-01'), exam('2026-11-20')])).toEqual({
      next: ['2026-12-11', '2026-12-02'],
    });
  });

  it('leaves out presentations', () => {
    const talk = exam('2026-12-08', { type: 'presentation' });
    expect(narrowed([exam('2026-11-20'), talk]).next).toEqual([
      '2026-12-11',
      '2026-12-02',
    ]);
    expect(narrowed([talk])).toEqual({});
  });
});
