import { minutesOfDay } from '@/common/utils/timeOfDay';
import type { Task } from '@/modules/tasks/types';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';

/** How many tasks home shows when it picks the next ones itself. */
const NEXT_TASK_COUNT = 3;
/** Everything due soon counts, up to where a list turns into a burden. */
const DUE_TASK_MAX_COUNT = 5;

export interface HomeTaskSelection {
  tasks: Task[];
  /**
   * The days they are due on, as YYYY-MM-DD, if they are the ones due soon;
   * null if they are just the next ones.
   */
  dueDays: string[] | null;
}

export interface HomeTaskOptions {
  now: Date;
  /** YYYY-MM-DD, like `dueBy`. */
  today: string;
  dueBy?: string;
  excludedId?: string;
  /** Whether what was due in today's lessons is no longer coming up. */
  isSchoolOver: boolean;
  timeZone: string;
}

/**
 * The tasks home shows: those still due from today until `dueBy`, or while
 * nothing is due that soon, the next ones in the order of the task list.
 */
export function selectHomeTasks(
  openTasks: readonly Task[],
  { now, today, dueBy, excludedId, isSchoolOver, timeZone }: HomeTaskOptions,
): HomeTaskSelection {
  const candidates = openTasks.filter(({ id }) => id !== excludedId);
  const dayOf = (task: Task) => schoolDayOf(new Date(task.dueDate), timeZone);
  const minutes = minutesOfDay(now);
  const isStillDueToday = ({ dueTime }: Task) =>
    dueTime?.kind === 'time' ? dueTime.minutes > minutes : !isSchoolOver;

  const due = dueBy
    ? candidates
        .filter((task) => {
          const day = dayOf(task);
          return day === today
            ? isStillDueToday(task)
            : today < day && day <= dueBy;
        })
        .slice(0, DUE_TASK_MAX_COUNT)
    : [];
  return due.length > 0
    ? { tasks: due, dueDays: [...new Set(due.map(dayOf))] }
    : { tasks: candidates.slice(0, NEXT_TASK_COUNT), dueDays: null };
}

export interface TaskDay {
  /** YYYY-MM-DD */
  date: string;
  /** Exams first. */
  tasks: Task[];
}

/** The tasks due from one day to another, by their day. */
export function tasksByDay(
  openTasks: readonly Task[],
  { from, to, timeZone }: { from: string; to: string; timeZone: string },
): TaskDay[] {
  const byDay = new Map<string, Task[]>();
  for (const task of openTasks) {
    const date = schoolDayOf(new Date(task.dueDate), timeZone);
    if (date < from || date > to) continue;
    byDay.set(date, [...(byDay.get(date) ?? []), task]);
  }
  const examsFirst = (a: Task, b: Task) =>
    Number(b.category === 'exam') - Number(a.category === 'exam');
  return [...byDay]
    .map(([date, tasks]) => ({ date, tasks: tasks.sort(examsFirst) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
