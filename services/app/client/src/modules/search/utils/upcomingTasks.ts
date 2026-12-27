import type { Task } from '@/modules/tasks/types';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';

/** The tasks still to do that are due from `now` on, the next one first. */
export function upcomingTasks(
  tasks: readonly Task[],
  {
    checkedIds,
    now,
    timeZone,
  }: { checkedIds: ReadonlySet<string>; now: Date; timeZone: string },
): Task[] {
  const today = schoolDayOf(now, timeZone);
  return tasks
    .map((task) => ({ task, due: new Date(task.dueDate) }))
    .filter(
      ({ task, due }) =>
        !checkedIds.has(task.id) && schoolDayOf(due, timeZone) >= today,
    )
    .sort((a, b) => a.due.getTime() - b.due.getTime())
    .map(({ task }) => task);
}
