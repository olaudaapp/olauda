import type { ItemType, TaskTag, TaskType } from '@/modules/tasks/types';

export const ASSIGNMENT_TAGS = [
  'homework',
  'dalton',
  'project',
  'submission',
  'preparation',
] as const satisfies readonly TaskTag[];

export const EXAM_TAGS = [
  'written_exam',
  'test',
  'oral_exam',
  'presentation',
  'practical_exam',
] as const satisfies readonly TaskTag[];

const ASSIGNMENT_TAG_SET: ReadonlySet<string> = new Set(ASSIGNMENT_TAGS);
const EXAM_TAG_SET: ReadonlySet<string> = new Set(EXAM_TAGS);

export function isValidTag(value: unknown): value is TaskTag {
  return (
    typeof value === 'string' &&
    (ASSIGNMENT_TAG_SET.has(value) || EXAM_TAG_SET.has(value))
  );
}

export function typeOfTag(tag: TaskTag): TaskType {
  return ASSIGNMENT_TAG_SET.has(tag) ? 'assignment' : 'exam';
}

export function tagBelongsToType(tag: TaskTag, type: TaskType): boolean {
  return typeOfTag(tag) === type;
}

/** Tags selectable under a task type (or all types), respecting the group's Dalton setting. */
export function tagsForType(type: ItemType, daltonEnabled: boolean): TaskTag[] {
  const assignments = ASSIGNMENT_TAGS.filter(
    (tag) => tag !== 'dalton' || daltonEnabled,
  );
  if (type === 'assignment') return [...assignments];
  if (type === 'exam') return [...EXAM_TAGS];
  return [...assignments, ...EXAM_TAGS];
}
