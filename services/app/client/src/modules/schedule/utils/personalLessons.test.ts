import { describe, expect, it } from 'vitest';
import type { Lesson, ScheduleSubject } from '@/modules/schedule/types';
import { personalLessons, type PersonalLessonOptions } from './personalLessons';

const subjects: ScheduleSubject[] = [
  {
    id: 'math',
    name: 'Math',
    courses: [
      { id: 'm1', name: 'M1' },
      { id: 'm2', name: 'M2' },
    ],
  },
];

const lesson = (id: string, extra: Partial<Lesson> = {}): Lesson => ({
  id,
  day: 1,
  slot: 1,
  duration: 1,
  subjectId: 'math',
  isDalton: false,
  ...extra,
});

const options = (
  extra: Partial<PersonalLessonOptions> = {},
): PersonalLessonOptions => ({
  courseIds: new Set(['m2']),
  hasCourseSelection: true,
  isPersonalized: true,
  schedulesCoursesIndividually: false,
  ...extra,
});

describe('personalLessons', () => {
  it("splits a lesson for the whole subject into the member's courses", () => {
    const { lessons, hiddenCount } = personalLessons(
      [lesson('a')],
      subjects,
      options(),
    );
    expect(hiddenCount).toBe(0);
    expect(lessons).toEqual([
      expect.objectContaining({
        id: 'a_m2',
        _originalId: 'a',
        subjectName: 'Math',
        courseId: 'm2',
        courseName: 'M2',
      }),
    ]);
  });

  it('goes by the courses the member took at the time', () => {
    const own = personalLessons(
      [
        lesson('subject'),
        lesson('own', { courseId: 'm1' }),
        lesson('later', { courseId: 'm1', validFrom: '2027-02-01' }),
      ],
      subjects,
      options({
        pastCourses: [
          { lastDay: '2026-10-31', courses: { math: 'deleted' } },
          { lastDay: '2027-01-31', courses: { math: 'm1' } },
        ],
      }),
    ).lessons.map(
      ({ id, validFrom, validUntil, courseName, outsideCourseSelection }) => ({
        id,
        days: `${validFrom ?? ''}/${validUntil ?? ''}`,
        courseName,
        isOwn: !outsideCourseSelection,
      }),
    );

    expect(own).toEqual([
      // A course deleted since has no name, but had the lesson.
      {
        id: 'subject_deleted',
        days: '/2026-10-31',
        courseName: undefined,
        isOwn: true,
      },
      {
        id: 'subject_m1',
        days: '2026-11-01/2027-01-31',
        courseName: 'M1',
        isOwn: true,
      },
      { id: 'subject_m2', days: '2027-02-01/', courseName: 'M2', isOwn: true },
      { id: 'own', days: '/2026-10-31', courseName: 'M1', isOwn: false },
      {
        id: 'own',
        days: '2026-11-01/2027-01-31',
        courseName: 'M1',
        isOwn: true,
      },
      { id: 'own', days: '2027-02-01/', courseName: 'M1', isOwn: false },
      { id: 'later', days: '2027-02-01/', courseName: 'M1', isOwn: false },
    ]);
  });

  it('counts only lessons of today as hidden', () => {
    const { hiddenCount } = personalLessons(
      [
        lesson('today', { validUntil: '2027-01-31' }),
        lesson('later', { validFrom: '2027-02-01' }),
      ],
      subjects,
      options({ courseIds: new Set(), today: '2026-12-02' }),
    );
    expect(hiddenCount).toBe(1);
  });

  it('counts a lesson none of whose courses the member takes as hidden', () => {
    const { lessons, hiddenCount } = personalLessons(
      [lesson('a')],
      subjects,
      options({ courseIds: new Set() }),
    );
    expect(lessons).toEqual([]);
    expect(hiddenCount).toBe(1);
  });

  it('names the course of a lesson that only carries its id', () => {
    const { lessons } = personalLessons(
      [lesson('a', { courseId: 'm1' })],
      subjects,
      options(),
    );
    expect(lessons).toEqual([
      expect.objectContaining({
        id: 'a',
        courseName: 'M1',
        subjectName: 'Math',
        outsideCourseSelection: true,
      }),
    ]);
  });

  it('keeps the names the lesson comes with', () => {
    const { lessons } = personalLessons(
      [lesson('a', { subjectName: 'Maths', courseId: 'x', courseName: 'X' })],
      subjects,
      options({ isPersonalized: false }),
    );
    expect(lessons[0]).toMatchObject({ subjectName: 'Maths', courseName: 'X' });
  });
});
