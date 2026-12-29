import {
  hasUnsavedChoice,
  isUnsavedPick,
} from '@/modules/tasks/utils/taskFormChoices';

/** What is picked in the note form. */
export interface NoteFormChoices {
  /** The subject's id, or '' while none is picked. */
  subject: string;
  /** The course's id, or '' while none is picked. */
  course: string;
  topic: string;
  /** The lesson select's value, or '' for none. */
  lesson: string;
}

/**
 * Whether closing the note form would lose a choice made in it, by the rule of
 * the task form. `filledIn` is what the form holds without the member's doing.
 */
export function hasUnsavedNoteChoice(
  current: NoteFormChoices,
  filledIn: NoteFormChoices,
  options: { isNew: boolean; ownCourse: string },
): boolean {
  return (
    hasUnsavedChoice(
      { ...current, type: null },
      { ...filledIn, type: null },
      options,
    ) ||
    isUnsavedPick(current.topic, filledIn.topic, options.isNew) ||
    isUnsavedPick(current.lesson, filledIn.lesson, options.isNew)
  );
}
