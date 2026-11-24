import type { Task } from '@/modules/tasks/types';

/** Far enough ahead to start studying, near enough to be pressing. */
export const STUDY_WINDOW_DAYS = 7;

/**
 * The open exam due soonest from today through the next
 * `STUDY_WINDOW_DAYS` days, which the library suggests studying for.
 */
export function examToStudyFor(
  tasks: readonly Task[],
  isChecked: (taskId: string) => boolean,
  now: Date = new Date(),
): Task | undefined {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(today);
  end.setDate(end.getDate() + STUDY_WINDOW_DAYS + 1);

  let soonest: { task: Task; due: number } | undefined;
  for (const task of tasks) {
    if (task.type !== 'exam' || isChecked(task.id)) continue;
    const due = new Date(task.dueDate).getTime();
    if (due < today.getTime() || due >= end.getTime()) continue;
    if (!soonest || due < soonest.due) soonest = { task, due };
  }
  return soonest?.task;
}
