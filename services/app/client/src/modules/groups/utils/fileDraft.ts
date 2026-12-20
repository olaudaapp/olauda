import type { FileDraftDto, FileDraftKind } from '@/api/schema';
import type { NotePrefill } from '@/modules/notes/types';
import type { TaskCategory, TaskPrefill } from '@/modules/tasks/types';
import type { PermissionKey } from '@/modules/groups/types';

export function draftChoices(
  permissions: readonly PermissionKey[],
): FileDraftKind[] {
  const choices: FileDraftKind[] = [];
  if (permissions.includes('create_items')) choices.push('assignment', 'exam');
  if (permissions.includes('create_notes')) choices.push('note');
  return choices;
}

function draftSubject(
  draft: FileDraftDto | undefined,
  fallback: NotePrefill | TaskPrefill,
) {
  const sameSubject =
    !draft?.subjectId || draft.subjectId === fallback.subjectId;
  const sameCourse =
    sameSubject && (!draft?.courseId || draft.courseId === fallback.courseId);
  return {
    subjectId: draft?.subjectId ?? fallback.subjectId,
    courseId: draft?.courseId ?? (sameSubject ? fallback.courseId : undefined),
    sameCourse,
  };
}

export function noteDraftPrefill(
  draft?: FileDraftDto,
  fallback: NotePrefill = {},
): NotePrefill {
  const { subjectId, courseId, sameCourse } = draftSubject(draft, fallback);
  const lesson = sameCourse ? fallback.lesson : undefined;
  return {
    title: draft?.title,
    subjectId,
    courseId,
    topic: draft?.topic ?? (sameCourse ? fallback.topic : undefined),
    lesson,
    guessLesson: !lesson,
  };
}

export function taskDraftPrefill(
  category: TaskCategory,
  draft?: FileDraftDto,
  fallback: TaskPrefill = {},
): TaskPrefill {
  const { subjectId, courseId, sameCourse } = draftSubject(draft, fallback);
  const task = draft?.kind === category ? draft : undefined;
  return {
    title: draft?.title,
    subjectId,
    courseId,
    type: task?.type ?? fallback.type,
    dueDate: task?.dueDate ?? (sameCourse ? fallback.dueDate : undefined),
    dueTime: task?.dueTime,
    lengthMins: task?.lengthMins,
    individualDates: task?.individualDates,
  };
}
