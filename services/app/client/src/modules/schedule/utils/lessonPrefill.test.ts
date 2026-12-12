import { describe, expect, it } from 'vitest';
import type { Lesson } from '@/modules/schedule/types';
import { lessonNotePrefill, lessonTaskPrefill } from './lessonPrefill';

function makeLesson(overrides: Partial<Lesson> = {}): Lesson {
  return {
    id: 'lesson-1',
    day: 1,
    slot: 1,
    duration: 1,
    isDalton: false,
    subjectId: 'subj-math',
    subjectName: 'Math',
    courseId: 'course-1',
    courseName: 'GK1',
    room: 'A101',
    ...overrides,
  };
}

describe('lessonTaskPrefill', () => {
  it('prefills subject, course, and due date for a regular lesson', () => {
    expect(lessonTaskPrefill(makeLesson(), '2026-05-11')).toEqual({
      prefill: {
        subjectId: 'subj-math',
        courseId: 'course-1',
        dueDate: '2026-05-11',
      },
    });
  });

  it('omits courseId and subjectId when the lesson has none', () => {
    expect(
      lessonTaskPrefill(
        makeLesson({ subjectId: null, courseId: null }),
        '2026-05-11',
      ),
    ).toEqual({
      prefill: {
        subjectId: undefined,
        courseId: undefined,
        dueDate: '2026-05-11',
      },
    });
  });

  it('prefills a Dalton assignment for a Dalton lesson', () => {
    expect(
      lessonTaskPrefill(
        makeLesson({ isDalton: true, subjectId: null, courseId: null }),
        '2026-05-11',
      ),
    ).toEqual({
      category: 'assignment',
      prefill: { type: 'dalton' },
    });
  });

  it('returns null for a cancelled lesson', () => {
    expect(
      lessonTaskPrefill(makeLesson({ cancelled: true }), '2026-05-11'),
    ).toBeNull();
  });
});

describe('lessonNotePrefill', () => {
  it('prefills subject, course, and lesson occurrence for a regular lesson', () => {
    expect(lessonNotePrefill(makeLesson(), '2026-05-11')).toEqual({
      subjectId: 'subj-math',
      courseId: 'course-1',
      lesson: {
        lessonId: 'lesson-1',
        date: '2026-05-11',
      },
    });
  });

  it('links to the scheduled lesson id for a per-course split copy', () => {
    expect(
      lessonNotePrefill(
        makeLesson({ id: 'lesson-1-course-1', _originalId: 'lesson-1' }),
        '2026-05-11',
      ),
    ).toEqual({
      subjectId: 'subj-math',
      courseId: 'course-1',
      lesson: {
        lessonId: 'lesson-1',
        date: '2026-05-11',
      },
    });
  });

  it('returns null for cancelled, Dalton, or subjectless lessons', () => {
    expect(
      lessonNotePrefill(makeLesson({ cancelled: true }), '2026-05-11'),
    ).toBeNull();
    expect(
      lessonNotePrefill(makeLesson({ isDalton: true }), '2026-05-11'),
    ).toBeNull();
    expect(
      lessonNotePrefill(makeLesson({ subjectId: null }), '2026-05-11'),
    ).toBeNull();
  });
});
