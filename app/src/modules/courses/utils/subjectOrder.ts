import { courseSelectionFor } from '@/modules/courses/types';

/**
 * Moves the subjects a member takes ahead of the others, keeping the order
 * within both parts. Everybody takes a subject without a course choice.
 */
export function takenSubjectsFirst<
  Subject extends { id: string; category: string },
>(
  subjects: readonly Subject[],
  enrolledSubjectIds: ReadonlySet<string>,
): Subject[] {
  const taken = (subject: Subject) =>
    courseSelectionFor(subject.category) === 'none' ||
    enrolledSubjectIds.has(subject.id);
  return [
    ...subjects.filter(taken),
    ...subjects.filter((subject) => !taken(subject)),
  ];
}
