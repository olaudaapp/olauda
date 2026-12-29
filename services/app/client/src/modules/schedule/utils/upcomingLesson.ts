import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import { lessonMinutes } from './slotTimes';
import { addDays } from '@/common/utils/isoDate';
import { DAYS_PER_WEEK } from './weekday';

/** A week's lessons with its changes applied, holidays left out. */
export interface LessonWeek {
  week: number;
  monday: Date;
  lessons: readonly Lesson[];
  /** When the periods of a weekday in it start and end. */
  timesOf: (day: number) => ScheduleConfig;
}

export interface UpcomingLesson {
  lesson: Lesson;
  week: number;
  /** Midnight of the day the lesson takes place on. */
  date: Date;
}

interface TimedLesson extends UpcomingLesson {
  start: Date;
  takesPlaceForMember: boolean;
}

/** Earlier first; of parallel lessons, one of the member's own courses first. */
function compareTimedLessons(a: TimedLesson, b: TimedLesson): number {
  return (
    a.start.getTime() - b.start.getTime() ||
    Number(b.takesPlaceForMember) - Number(a.takesPlaceForMember)
  );
}

/**
 * The next lesson to start after `now` that is not cancelled. Null when none
 * does within the next seven days: that far off, nobody needs it yet.
 */
export function findUpcomingLesson(
  weeks: readonly LessonWeek[],
  takenCourseIds: ReadonlySet<string>,
  now: Date,
): UpcomingLesson | null {
  const tooFarOff = addDays(now, DAYS_PER_WEEK);
  tooFarOff.setHours(0, 0, 0, 0);

  const [next] = weeks
    .flatMap(({ week, monday, lessons, timesOf }) =>
      lessons
        .filter((lesson) => !lesson.cancelled)
        .map((lesson): TimedLesson => {
          const date = addDays(monday, lesson.day - 1);
          const start = new Date(date);
          start.setMinutes(lessonMinutes(timesOf(lesson.day), lesson).start);
          return {
            lesson,
            week,
            date,
            start,
            takesPlaceForMember:
              !!lesson.courseId && takenCourseIds.has(lesson.courseId),
          };
        }),
    )
    .filter(({ start, date }) => start > now && date < tooFarOff)
    .sort(compareTimedLessons);

  return next
    ? { lesson: next.lesson, week: next.week, date: next.date }
    : null;
}
