import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import { slotStartMinutes } from '@/modules/schedule/utils/slotTimes';
import {
  addDays,
  isoDate,
  parseIsoDate,
} from '@/modules/schedule/utils/weekday';
import type { Task } from '@/modules/tasks/types';
import { schoolDayOf } from './dueDate';
import {
  isLessonOf,
  ownCourseIdsOf,
  takesPlace,
  type DueLessonSchedule,
} from './dueLesson';

/** Mirrors `MAX_DAYS_TO_NEXT_LESSON` of the server's suggestions. */
const MAX_DAYS_SINCE_LESSON = 14;

const timeFormats = new Map<string, Intl.DateTimeFormat>();

/** The time of day of an instant in the group's time zone, in minutes since midnight. */
function schoolMinutesOf(instant: Date, timeZone: string): number {
  let format = timeFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    timeFormats.set(timeZone, format);
  }
  const [hours = 0, minutes = 0] = format
    .format(instant)
    .split(':')
    .map(Number);
  return hours * 60 + minutes;
}

export interface LessonsAround {
  /** The lessons of a YYYY-MM-DD day, its changes applied; none on a day off. */
  lessonsOn: (date: string) => readonly Lesson[];
  /** When the periods of a YYYY-MM-DD day start and end. */
  timesOn: (date: string) => ScheduleConfig;
  /** The courses the member takes. */
  courses: DueLessonSchedule['courses'];
  /** The group's. */
  timeZone: string;
}

/**
 * The lesson a task was most likely given in: the last one of its subject to
 * begin before somebody added it, as the server counts homework too. Many are
 * added in the evening, or not until the day before they are due.
 */
export function lessonThatGave(
  task: Pick<Task, 'subjectId' | 'courseId' | 'createdAt'>,
  { lessonsOn, timesOn, courses, timeZone }: LessonsAround,
): { date: string; lesson: Lesson } | null {
  if (!task.subjectId) return null;
  const added = new Date(task.createdAt);
  const addedOn = parseIsoDate(schoolDayOf(added, timeZone));
  const ownCourseIds = ownCourseIdsOf(task, courses);
  for (let back = 0; back <= MAX_DAYS_SINCE_LESSON; back++) {
    const date = isoDate(addDays(addedOn, -back));
    const begun = lessonsOn(date).filter(
      (lesson) =>
        takesPlace(lesson) &&
        isLessonOf(lesson, task, ownCourseIds) &&
        (back > 0 ||
          slotStartMinutes(timesOn(date), lesson.day, lesson.slot) <=
            schoolMinutesOf(added, timeZone)),
    );
    const last = begun.toSorted((a, b) => b.slot - a.slot)[0];
    if (last) return { date, lesson: last };
  }
  return null;
}
