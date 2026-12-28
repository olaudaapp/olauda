import type { Lesson, ScheduleSubject } from '@/modules/schedule/types';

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

/** The subject a lesson only names so far, since the group does not have it yet. */
const newSubjectName = (lesson: Lesson) =>
  lesson.isDalton || lesson.subjectId ? null : (lesson.subjectName ?? null);

/** The subjects a draft's lessons name that the group still has to get, each once. */
export function missingSubjectNames(
  lessons: readonly Lesson[],
  subjects: readonly ScheduleSubject[],
): string[] {
  const missing = new Map<string, string>();
  for (const lesson of lessons) {
    const name = newSubjectName(lesson);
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
): Lesson[] {
  return lessons.map((lesson) => {
    const name = newSubjectName(lesson);
    const subject = name ? subjectByName(subjects, name) : undefined;
    return subject ? { ...lesson, subjectId: subject.id } : lesson;
  });
}

/** The school days with every other weekday a lesson is on, in order. */
export function withLessonDays(
  schoolDays: readonly number[],
  lessons: readonly Pick<Lesson, 'day'>[],
): number[] {
  const days = new Set([...schoolDays, ...lessons.map(({ day }) => day)]);
  return [...days].sort((a, b) => a - b);
}
