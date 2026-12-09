import type { DueTimeDto, IndividualDatesDto } from '@/api/schema';
import type { Task, TaskType } from '@/modules/tasks/types';
import {
  addDays,
  isoDate,
  parseIsoDate,
} from '@/modules/schedule/utils/weekday';

/** When on its day a task is due, as chosen in the form. */
export type DueTimeChoice =
  /** In the subject's lesson that day, whichever period it falls in. */
  | { kind: 'lesson' }
  /** In a period of the day, whatever lesson it holds. */
  | { kind: 'period'; slot: number }
  /** At a time of day, in minutes since midnight. */
  | { kind: 'time'; minutes: number };

/** When on its day a task is due, with the subject's lesson settled to its period. */
export type DueTime =
  | { kind: 'lesson'; slot: number }
  | { kind: 'period'; slot: number }
  | { kind: 'time'; minutes: number };

/** A period of the school day, as the form offers it. */
export interface DuePeriod {
  slot: number;
  /** When it starts, `HH:MM`. */
  start: string;
}

/** When a task is due: on one day, or within days where each student has a date of their own. */
export type TaskDue =
  | { kind: 'day'; date: string; time: DueTime | null }
  | {
      kind: 'individual';
      earliest: string;
      latest: string;
      /** Every student's date falls in one of the subject's lessons. */
      inLessons: boolean;
    };

export interface TaskTiming {
  due: TaskDue;
  /** How long the exam takes, in minutes, where it is known. */
  lengthMins: number | null;
}

/**
 * The subject's lesson only counts while the day has one; a day without
 * leaves the task without a known time.
 */
export function resolveDueTime(
  choice: DueTimeChoice,
  lessonSlot: number | null,
): DueTime | null {
  if (choice.kind !== 'lesson') return choice;
  return lessonSlot === null ? null : { kind: 'lesson', slot: lessonSlot };
}

/** Exams students take in turns, which can spread over several lessons or days. */
const INDIVIDUAL_DATE_TYPES: ReadonlySet<TaskType> = new Set([
  'oral_exam',
  'presentation',
  'practical_exam',
]);

export const allowsIndividualDates = (type: TaskType | null): boolean =>
  type !== null && INDIVIDUAL_DATE_TYPES.has(type);

/** A week later, where the subject's lesson most likely comes round again. */
export const defaultLatestDate = (earliest: string): string =>
  isoDate(addDays(parseIsoDate(earliest), 7));

const EXAM_LENGTH_STEP_MINS = 5;
/** Long enough for the longest final exams. */
const EXAM_LENGTH_MAX_MINS = 360;

/** Every length an exam can be given, shortest first. */
export const EXAM_LENGTHS_MINS: readonly number[] = Array.from(
  { length: EXAM_LENGTH_MAX_MINS / EXAM_LENGTH_STEP_MINS },
  (_, index) => (index + 1) * EXAM_LENGTH_STEP_MINS,
);

/**
 * The one day the API keeps for a task, until it learns the rest: the day
 * itself, or the first one a student can be due on.
 */
export function listedDueDate(due: TaskDue): string {
  return due.kind === 'day' ? due.date : due.earliest;
}

/** Timing fields as the API accepts them on create and update. */
export interface TaskTimingPayload {
  dueTime: DueTimeDto | null;
  individualDates: IndividualDatesDto | null;
  lengthMins: number | null;
}

/** Converts the form's timing state into the API payload fields. */
export function timingPayload({
  due,
  lengthMins,
}: TaskTiming): TaskTimingPayload {
  if (due.kind === 'individual') {
    return {
      dueTime: null,
      individualDates: {
        latestDate: due.latest,
        inLessons: due.inLessons,
      },
      lengthMins,
    };
  }
  const dueTime: DueTimeDto | null =
    due.time === null
      ? null
      : due.time.kind === 'lesson'
        ? { kind: 'lesson' }
        : due.time.kind === 'period'
          ? { kind: 'period', slot: due.time.slot }
          : { kind: 'time', minutes: due.time.minutes };
  return {
    dueTime,
    individualDates: null,
    lengthMins,
  };
}

/** Minutes since midnight of an assignment's deadline, or null when it has none. */
export function assignmentDeadlineMinutes(
  task: Pick<Task, 'category'> & Partial<Pick<Task, 'dueTime'>>,
): number | null {
  return task.category === 'assignment' && task.dueTime?.kind === 'time'
    ? task.dueTime.minutes
    : null;
}
