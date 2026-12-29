import type { TaskType } from '@/modules/tasks/types';

/** What is picked in the task form, besides when the task is due. */
export interface TaskFormChoices {
  type: TaskType | null;
  /** The subject's id, or '' while none is picked. */
  subject: string;
  /** The course's id, or '' while none is picked. */
  course: string;
}

/** Whether closing would lose this pick. Clearing one in a new form loses nothing. */
export const isUnsavedPick = (
  choice: string | null,
  before: string | null,
  isNew: boolean,
) => choice !== before && !(isNew && !choice);

/**
 * Whether closing the form would lose a choice made in it. The member's own
 * course is none, as the form fills it in by itself, and neither is clearing
 * a choice in a new task.
 */
export function hasUnsavedChoice(
  current: TaskFormChoices,
  opened: TaskFormChoices,
  { isNew, ownCourse }: { isNew: boolean; ownCourse: string },
): boolean {
  if (isUnsavedPick(current.type, opened.type, isNew)) return true;
  // Another subject brings its own course along.
  if (current.subject !== opened.subject) {
    return isUnsavedPick(current.subject, opened.subject, isNew);
  }
  const isFilledIn = !opened.course && current.course === ownCourse;
  return isUnsavedPick(current.course, opened.course, isNew) && !isFilledIn;
}
