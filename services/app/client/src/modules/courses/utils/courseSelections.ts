import { courseSelectionFor, type Subject } from '@/modules/courses/types';

/** The choice of an optional subject that is not taken. */
export const NO_COURSE = 'NONE';

/**
 * The course shown for each subject that has one to pick: the picked one while
 * it is still offered, else the saved one, else nothing yet for a required
 * subject and no course for an optional one.
 */
export function courseSelections(
  subjects: readonly Subject[],
  saved: readonly { subjectId: string; courseId: string }[],
  picked: Readonly<Record<string, string>> = {},
): Record<string, string> {
  return Object.fromEntries(
    subjects.map((subject) => {
      const optional = courseSelectionFor(subject.category) === 'optional';
      const offers = (courseId: string) =>
        subject.courses.some((course) => course.id === courseId) ||
        (optional && courseId === NO_COURSE);
      const own = picked[subject.id];
      const shown =
        own && offers(own)
          ? own
          : saved.find(
              (course) =>
                course.subjectId === subject.id && offers(course.courseId),
            )?.courseId;
      return [subject.id, shown ?? (optional ? NO_COURSE : '')];
    }),
  );
}
