import type {
  Task,
  TaskCategory,
  TaskCategoryTab,
  TaskType,
} from '@/modules/tasks/types';

export const ASSIGNMENT_TYPES = [
  'homework',
  'dalton',
  'project',
  'submission',
  'preparation',
] as const satisfies readonly TaskType[];

export const EXAM_TYPES = [
  'written_exam',
  'test',
  'oral_exam',
  'presentation',
  'practical_exam',
] as const satisfies readonly TaskType[];

const ASSIGNMENT_TYPE_SET: ReadonlySet<string> = new Set(ASSIGNMENT_TYPES);
const EXAM_TYPE_SET: ReadonlySet<string> = new Set(EXAM_TYPES);

export function isValidTaskType(value: unknown): value is TaskType {
  return (
    typeof value === 'string' &&
    (ASSIGNMENT_TYPE_SET.has(value) || EXAM_TYPE_SET.has(value))
  );
}

export function categoryOfType(type: TaskType): TaskCategory {
  return ASSIGNMENT_TYPE_SET.has(type) ? 'assignment' : 'exam';
}

export function typeBelongsToCategory(
  type: TaskType,
  category: TaskCategory,
): boolean {
  return categoryOfType(type) === category;
}

const HOMEWORK_TYPES: ReadonlySet<TaskType> = new Set([
  'homework',
  'preparation',
]);

/**
 * Whether the task can be what a lesson gave as homework, as the server's
 * `suggestions::service` counts it: one without a type can be too.
 */
export const isHomework = ({
  category,
  type,
}: Pick<Task, 'category' | 'type'>) =>
  category === 'assignment' && (!type || HOMEWORK_TYPES.has(type));

/** Types selectable in a category (or all of them), respecting the group's Dalton setting. */
export function typesForCategory(
  category: TaskCategoryTab,
  daltonEnabled: boolean,
): TaskType[] {
  const assignments = ASSIGNMENT_TYPES.filter(
    (type) => type !== 'dalton' || daltonEnabled,
  );
  if (category === 'assignment') return [...assignments];
  if (category === 'exam') return [...EXAM_TYPES];
  return [...assignments, ...EXAM_TYPES];
}
