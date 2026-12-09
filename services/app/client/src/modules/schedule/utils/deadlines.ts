import type { Task, TaskType } from '@/modules/tasks/types';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import { assignmentDeadlineMinutes } from '@/modules/tasks/utils/taskTiming';

/** Uncompleted deadlines turn danger-colored this many minutes before they are due. */
export const DEADLINE_URGENT_MINUTES = 30;

/** Starting at 2 hours, deadline countdowns round to whole hours instead of minutes. */
export const DEADLINE_HOUR_ROUNDING_MINUTES = 120;

export type DividerTone = 'default' | 'success' | 'danger';

export interface ScheduleDeadline {
  task: Task;
  /** Minutes since midnight (`0..=1439`). */
  minutes: number;
  completed: boolean;
}

export type DeadlineCountdown =
  { unit: 'minutes'; value: number } | { unit: 'hours'; value: number };

export type DeadlineLabelKey =
  'default' | 'homework' | 'dalton' | 'project' | 'submission' | 'preparation';

const ASSIGNMENT_LABEL_KEYS: ReadonlySet<string> = new Set([
  'homework',
  'dalton',
  'project',
  'submission',
  'preparation',
]);

export function deadlineLabelKey(
  type: TaskType | null | undefined,
): DeadlineLabelKey {
  return type && ASSIGNMENT_LABEL_KEYS.has(type)
    ? (type as DeadlineLabelKey)
    : 'default';
}

/**
 * Assignment deadlines on `date` (`YYYY-MM-DD`) that fall strictly after the
 * member's end of day, earliest first. Returns none when the day has no end
 * of day.
 */
export function deadlinesAfterDayEnd(
  tasks: readonly Task[],
  checkedIds: ReadonlySet<string>,
  date: string,
  dayEndMinutes: number | null,
  timeZone: string,
): ScheduleDeadline[] {
  if (dayEndMinutes === null) return [];
  const entries: { deadline: ScheduleDeadline; index: number }[] = [];
  tasks.forEach((task, index) => {
    const minutes = assignmentDeadlineMinutes(task);
    if (minutes === null || minutes <= dayEndMinutes) return;
    if (schoolDayOf(new Date(task.dueDate), timeZone) !== date) return;
    entries.push({
      deadline: {
        task,
        minutes,
        completed: checkedIds.has(task.id),
      },
      index,
    });
  });
  return entries
    .sort(
      (a, b) => a.deadline.minutes - b.deadline.minutes || a.index - b.index,
    )
    .map(({ deadline }) => deadline);
}

/**
 * Completed deadlines stay success-colored; uncompleted ones turn danger-colored
 * starting 30 minutes before they are due (and on any day already past).
 */
export function deadlineTone(
  deadline: Pick<ScheduleDeadline, 'minutes' | 'completed'>,
  date: string,
  todayDate: string,
  minutesToday: number,
): DividerTone {
  if (deadline.completed) return 'success';
  if (date < todayDate) return 'danger';
  if (
    date === todayDate &&
    minutesToday >= deadline.minutes - DEADLINE_URGENT_MINUTES
  ) {
    return 'danger';
  }
  return 'default';
}

/**
 * Remaining time until the next uncompleted deadline after the day's end once
 * end of day has been reached, in minutes; null before end of day or when no
 * uncompleted deadline remains ahead.
 */
export function minutesUntilNextOpenDeadline(
  deadlines: readonly Pick<ScheduleDeadline, 'minutes' | 'completed'>[],
  dayEndMinutes: number | null,
  minutesToday: number,
): number | null {
  if (dayEndMinutes === null || minutesToday < dayEndMinutes) return null;
  const next = deadlines.find(
    (deadline) => !deadline.completed && deadline.minutes > minutesToday,
  );
  return next ? next.minutes - minutesToday : null;
}

/**
 * Formats remaining minutes until a deadline: whole hours (rounded) starting
 * at 2 hours, minutes below that.
 */
export function formatDeadlineCountdown(
  minutesLeft: number,
): DeadlineCountdown {
  if (minutesLeft >= DEADLINE_HOUR_ROUNDING_MINUTES) {
    return { unit: 'hours', value: Math.round(minutesLeft / 60) };
  }
  return { unit: 'minutes', value: Math.max(1, minutesLeft) };
}
