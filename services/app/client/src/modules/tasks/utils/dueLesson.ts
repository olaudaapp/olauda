import { minutesOfDay } from '@/common/utils/timeOfDay';
import type {
  Holiday,
  Lesson,
  Schedule,
  ScheduleConfig,
  Substitution,
} from '@/modules/schedule/types';
import type { Task } from '@/modules/tasks/types';
import { holidayOn } from '@/modules/schedule/utils/holidays';
import {
  lessonCourseId,
  lessonLastSlot,
  lessonSubjectId,
} from '@/modules/schedule/utils/lesson';
import {
  dayEndMinutesOf,
  slotStartMinutes,
} from '@/modules/schedule/utils/slotTimes';
import { lessonsOfWeek } from '@/modules/schedule/utils/substitutions';
import { timesOn } from '@/modules/schedule/utils/timetables';
import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { daysSinceMonday, mondayOf } from '@/modules/schedule/utils/weekday';
import { schoolDayOf } from './dueDate';
import { assignmentDeadlineMinutes } from './taskTiming';

/**
 * When on its due day a task is likely due, as told by its subject's lessons
 * that day: in the first one that takes place, at no known time if the day has
 * none, or not at all if every one of them is cancelled.
 */
export type DueLesson =
  { kind: 'lesson'; slot: number } | { kind: 'none' } | { kind: 'cancelled' };

const DUE_LESSON_RANK: Record<DueLesson['kind'], number> = {
  lesson: 0,
  none: 1,
  cancelled: 2,
};

export interface DueLessonSchedule extends Pick<
  Schedule,
  'timetables' | 'lessons' | 'abWeeks'
> {
  substitutionsOfWeek: (weekStart: string) => readonly Substitution[];
  /** The courses the member takes. */
  courses: readonly { subjectId: string; courseId: string }[];
  /** The group's, which decides on which day a task is due. */
  timeZone: string;
}

type DueSubject = Pick<Task, 'subjectId' | 'courseId'>;
type DueTask = DueSubject &
  Pick<Task, 'dueDate'> &
  Partial<Pick<Task, 'category' | 'dueTime'>>;

interface SchoolDay {
  /** YYYY-MM-DD, the same for every task due that day. */
  key: string;
  /** The Monday of its week as YYYY-MM-DD, as substitutions name weeks. */
  weekStart: string;
  /** Numbered from Monday = 1, as lessons name their day. */
  day: number;
}

function schoolDayOfTask(
  task: Pick<Task, 'dueDate'>,
  timeZone: string,
): SchoolDay {
  const key = schoolDayOf(new Date(task.dueDate), timeZone);
  const date = parseIsoDate(key);
  return {
    key,
    weekStart: isoDate(mondayOf(date)),
    day: daysSinceMonday(date) + 1,
  };
}

/** The first and last week the tasks are due in, by their Mondays. */
export function dueWeekRange(
  tasks: readonly Pick<Task, 'dueDate'>[],
  timeZone: string,
): { from: string; to: string } | null {
  const weekStarts = tasks.map(
    (task) => schoolDayOfTask(task, timeZone).weekStart,
  );
  if (weekStarts.length === 0) return null;
  weekStarts.sort();
  return { from: weekStarts[0]!, to: weekStarts.at(-1)! };
}

/*
 * A lesson for the whole subject belongs to each of its courses. A task for
 * the whole subject is due in the member's own course of it where they take
 * one, as another course's lesson may come at a different time.
 */
export function isLessonOf(
  lesson: Lesson,
  task: DueSubject,
  ownCourseIds: ReadonlySet<string>,
): boolean {
  if (lesson.isDalton || lessonSubjectId(lesson) !== task.subjectId) {
    return false;
  }
  const courseId = lessonCourseId(lesson);
  if (!courseId) return true;
  if (task.courseId) return courseId === task.courseId;
  return ownCourseIds.size === 0 || ownCourseIds.has(courseId);
}

// A lesson given over to another subject is as good as cancelled for its own.
export const takesPlace = (lesson: Lesson) =>
  !lesson.cancelled && !lesson.isSubstitutedSubject;

export const ownCourseIdsOf = (
  task: DueSubject,
  courses: DueLessonSchedule['courses'],
): ReadonlySet<string> =>
  new Set(
    courses
      .filter(({ subjectId }) => subjectId === task.subjectId)
      .map(({ courseId }) => courseId),
  );

function dueLessonAmong(
  dayLessons: readonly Lesson[],
  task: DueSubject & Partial<Pick<Task, 'dueTime'>>,
  courses: DueLessonSchedule['courses'],
): DueLesson {
  if (task.dueTime?.kind === 'period') {
    return { kind: 'lesson', slot: task.dueTime.slot };
  }
  if (!task.subjectId) return { kind: 'none' };
  const ownCourseIds = ownCourseIdsOf(task, courses);
  const matching = dayLessons.filter((lesson) =>
    isLessonOf(lesson, task, ownCourseIds),
  );
  if (matching.length === 0) return { kind: 'none' };
  const held = matching.filter(takesPlace);
  if (held.length === 0) return { kind: 'cancelled' };
  return {
    kind: 'lesson',
    slot: Math.min(...held.map((lesson) => Number(lesson.slot))),
  };
}

function compareDueLessons(a: DueLesson, b: DueLesson): number {
  const byRank = DUE_LESSON_RANK[a.kind] - DUE_LESSON_RANK[b.kind];
  if (byRank !== 0 || a.kind !== 'lesson' || b.kind !== 'lesson') return byRank;
  return a.slot - b.slot;
}

/**
 * The tasks with the days in the order they came in, and the tasks of a day
 * in the order they are likely due in: those due in a lesson by its slot,
 * then those whose subject has no lesson that day, then those whose lessons
 * are all cancelled. `ownCoursesFirst` lets a task of a course the member
 * takes go ahead of one of another course where nothing else tells them apart.
 * Tasks alike in all of this keep their order.
 */
export function inDueOrder<T extends DueTask & Pick<Task, 'takesCourse'>>(
  tasks: readonly T[],
  schedule: DueLessonSchedule,
  { ownCoursesFirst }: { ownCoursesFirst: boolean },
): T[] {
  const lessonsByWeek = new Map<string, Lesson[]>();
  const lessonsIn = (weekStart: string) => {
    let weekLessons = lessonsByWeek.get(weekStart);
    if (!weekLessons) {
      weekLessons = lessonsOfWeek(
        schedule,
        weekStart,
        schedule.substitutionsOfWeek(weekStart),
      );
      lessonsByWeek.set(weekStart, weekLessons);
    }
    return weekLessons;
  };

  const dayOrder = new Map<string, number>();
  const entries = tasks.map((task, index) => {
    const schoolDay = schoolDayOfTask(task, schedule.timeZone);
    if (!dayOrder.has(schoolDay.key)) dayOrder.set(schoolDay.key, index);
    const dayLessons = lessonsIn(schoolDay.weekStart).filter(
      (lesson) => lesson.day === schoolDay.day,
    );
    return {
      task,
      index,
      dayIndex: dayOrder.get(schoolDay.key)!,
      dueLesson: dueLessonAmong(dayLessons, task, schedule.courses),
      isOtherCourse: ownCoursesFirst && !task.takesCourse,
    };
  });

  return entries
    .sort(
      (a, b) =>
        a.dayIndex - b.dayIndex ||
        compareDueLessons(a.dueLesson, b.dueLesson) ||
        Number(a.isOtherCourse) - Number(b.isOtherCourse) ||
        a.index - b.index,
    )
    .map(({ task }) => task);
}

export interface LessonOnDate {
  lesson: Lesson;
  /** The day the lesson takes place, as YYYY-MM-DD. */
  date: string;
  /** Every lesson of that day, with the week's changes applied. */
  dayLessons: readonly Lesson[];
  /** Schedule times, used to keep deadlines after end of day off lesson pages. */
  config?: ScheduleConfig;
}

/**
 * Whether a task is due in the lesson: it is due that day, and the lesson is
 * the first of its subject's lessons that day to take place (or one of them if
 * they are all cancelled), or the specific period chosen for it. An assignment
 * whose deadline falls after the member's end of day belongs below the day's
 * end in the schedule instead of in the lesson.
 */
export function isDueInLesson(
  task: DueTask,
  { lesson, date, dayLessons, config }: LessonOnDate,
  courses: DueLessonSchedule['courses'],
  timeZone: string,
): boolean {
  if (
    !task.subjectId ||
    schoolDayOfTask(task, timeZone).key !== date ||
    !isLessonOf(lesson, task, ownCourseIdsOf(task, courses))
  ) {
    return false;
  }
  const deadline = task.category
    ? assignmentDeadlineMinutes({
        category: task.category,
        dueTime: task.dueTime,
      })
    : null;
  if (deadline !== null && config) {
    const dayEnd = dayEndMinutesOf(dayLessons, config, lesson.day);
    if (dayEnd !== null && deadline > dayEnd) return false;
  }
  if (task.dueTime?.kind === 'period') {
    const { slot } = task.dueTime;
    return lesson.slot <= slot && slot <= lessonLastSlot(lesson);
  }
  const dueLesson = dueLessonAmong(dayLessons, task, courses);
  if (dueLesson.kind === 'cancelled') return true;
  return (
    dueLesson.kind === 'lesson' &&
    takesPlace(lesson) &&
    dueLesson.slot === Number(lesson.slot)
  );
}

/** The member's schedule for the days ahead, as a new task's form looks into it. */
export interface LessonCalendar extends Schedule {
  substitutionsOfWeek: (weekStart: string) => readonly Substitution[];
  holidays: readonly Holiday[];
  /** The courses the member takes. */
  courses: DueLessonSchedule['courses'];
}

/** The lessons of a YYYY-MM-DD day with its week's changes applied; none on a holiday. */
function lessonsOnDay(date: string, calendar: LessonCalendar): Lesson[] {
  if (holidayOn(calendar.holidays, date)) return [];
  const day = parseIsoDate(date);
  const weekday = daysSinceMonday(day) + 1;
  const weekStart = isoDate(mondayOf(day));
  return lessonsOfWeek(
    calendar,
    weekStart,
    calendar.substitutionsOfWeek(weekStart),
  ).filter((lesson) => lesson.day === weekday);
}

/**
 * The period a task of the subject due on a YYYY-MM-DD day is due in: that of
 * the first of the subject's lessons that day to take place. Null if none does.
 */
export function dueSlotOn(
  subject: DueSubject,
  date: string,
  calendar: LessonCalendar,
): number | null {
  const dueLesson = dueLessonAmong(
    lessonsOnDay(date, calendar),
    subject,
    calendar.courses,
  );
  return dueLesson.kind === 'lesson' ? dueLesson.slot : null;
}

/**
 * The first day, from today up to `maxDaysAhead` days later, whose lesson of
 * the subject has yet to start: when a new task of it is most likely due.
 */
export function nextLessonDay(
  subject: DueSubject,
  calendar: LessonCalendar,
  now: Date,
  maxDaysAhead: number,
): string | null {
  const minutesNow = minutesOfDay(now);
  for (let ahead = 0; ahead <= maxDaysAhead; ahead++) {
    const day = addDays(now, ahead);
    const date = isoDate(day);
    const slot = dueSlotOn(subject, date, calendar);
    if (slot === null) continue;
    const started =
      ahead === 0 &&
      slotStartMinutes(
        timesOn(calendar, date),
        daysSinceMonday(day) + 1,
        slot,
      ) <= minutesNow;
    if (!started) return date;
  }
  return null;
}
