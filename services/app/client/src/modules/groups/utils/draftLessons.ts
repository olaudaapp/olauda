import type { LessonField } from '@/modules/groups/types';
import type { Lesson, ScheduleSubject } from '@/modules/schedule/types';
import { lessonLastSlot } from '@/modules/schedule/utils/lesson';

const COMPARED_FIELDS = [
  'day',
  'slot',
  'duration',
  'room',
  'subjectId',
  'subjectName',
  'courseId',
  'isDalton',
  'abWeek',
] as const satisfies readonly (keyof Lesson)[];

/** Whether two lessons are the same to whoever reads the schedule. */
export function sameLesson(
  a: Omit<Lesson, 'id'>,
  b: Omit<Lesson, 'id'>,
): boolean {
  return COMPARED_FIELDS.every(
    (field) => (a[field] ?? null) === (b[field] ?? null),
  );
}

const subjectByName = <Subject extends ScheduleSubject>(
  subjects: readonly Subject[],
  name: string,
) =>
  subjects.find((subject) => subject.name.toLowerCase() === name.toLowerCase());

/**
 * The subject a lesson only names so far, since the group does not have it yet.
 * A lesson that is `saved` like that is of a subject deleted since, which it
 * does not bring back.
 */
function newSubjectName(lesson: Lesson, saved: readonly Lesson[]) {
  if (lesson.isDalton || lesson.subjectId || !lesson.subjectName) return null;
  const isDeleted = saved.some(
    ({ id, subjectId, subjectName }) =>
      id === lesson.id && !subjectId && subjectName === lesson.subjectName,
  );
  return isDeleted ? null : lesson.subjectName;
}

/** The subjects a draft's lessons name that the group still has to get, each once. */
export function missingSubjectNames(
  lessons: readonly Lesson[],
  subjects: readonly ScheduleSubject[],
  saved: readonly Lesson[] = [],
): string[] {
  const missing = new Map<string, string>();
  for (const lesson of lessons) {
    const name = newSubjectName(lesson, saved);
    if (!name || subjectByName(subjects, name)) continue;
    const key = name.toLowerCase();
    if (!missing.has(key)) missing.set(key, name);
  }
  return [...missing.values()];
}

/** The lessons with the ids of the subjects they only named so far. */
export function withSubjectIds(
  lessons: readonly Lesson[],
  subjects: readonly ScheduleSubject[],
  saved: readonly Lesson[] = [],
): Lesson[] {
  return lessons.map((lesson) => {
    const name = newSubjectName(lesson, saved);
    const subject = name ? subjectByName(subjects, name) : undefined;
    return subject ? { ...lesson, subjectId: subject.id } : lesson;
  });
}

/** The lessons that fill a period of a day, also those that began before it. */
export const lessonsAt = (
  lessons: readonly Lesson[],
  { day, slot }: LessonField,
): Lesson[] =>
  lessons.filter(
    (lesson) =>
      lesson.day === day &&
      lesson.slot <= slot &&
      slot <= lessonLastSlot(lesson),
  );

/** The school days with every other weekday a lesson is on, in order. */
export function withLessonDays(
  schoolDays: readonly number[],
  lessons: readonly Pick<Lesson, 'day'>[],
): number[] {
  const days = new Set([...schoolDays, ...lessons.map(({ day }) => day)]);
  return [...days].sort((a, b) => a - b);
}
