import { describe, expect, it } from 'vitest';
import type { Lesson, Substitution } from '@/modules/schedule/types';
import { changeFormOf } from './changeForm';

const latin = { id: 'latin', name: 'Latin' };
const french = { id: 'french', name: 'French' };

/** A lesson of the whole subject, as the weekly schedule holds it. */
const lesson: Lesson = {
  id: 'lesson',
  day: 2,
  slot: 3,
  duration: 1,
  room: 'A1',
  isDalton: false,
};

const change: Substitution = {
  id: 'change',
  lessonId: 'lesson',
  weekStart: '2027-01-04',
  cancelled: true,
  createdAt: '2027-01-01',
};

describe('changeFormOf', () => {
  it('starts a new change for the course the lesson was shown as', () => {
    expect(changeFormOf(lesson, null, 'latin', [latin, french]).courseId).toBe(
      'latin',
    );
  });

  it('starts it for everyone where no single course was shown', () => {
    expect(changeFormOf(lesson, null, null, [latin, french]).courseId).toBe('');
  });

  it('starts it for everyone where the subject has no other course', () => {
    expect(changeFormOf(lesson, null, 'latin', [latin]).courseId).toBe('');
  });

  it('keeps a lesson of one course with that course', () => {
    const own = { ...lesson, courseId: 'french' };
    expect(changeFormOf(own, null, 'french', [latin, french]).courseId).toBe(
      'french',
    );
  });

  it('keeps an existing change for whom it was made', () => {
    const courses = [latin, french];
    expect(changeFormOf(lesson, change, 'latin', courses)).toMatchObject({
      courseId: '',
      cancelled: true,
    });
    expect(
      changeFormOf(lesson, { ...change, courseId: 'french' }, 'latin', courses)
        .courseId,
    ).toBe('french');
  });

  it('reads the lesson’s own day as no change', () => {
    expect(changeFormOf(lesson, { ...change, day: 2 }, null, []).day).toBe(
      null,
    );
    expect(changeFormOf(lesson, { ...change, day: 4 }, null, []).day).toBe(4);
  });
});
