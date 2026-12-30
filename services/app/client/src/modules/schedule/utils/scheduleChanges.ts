import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import { lessonSpan } from './lesson';
import { lessonMinutes } from './slotTimes';
import { addDays } from '@/common/utils/isoDate';

/**
 * Whether its change turns the lesson out differently: cancelled, moved, or
 * with another length, subject or room.
 */
function isChanged(lesson: Lesson): boolean {
  const { _original: original } = lesson;
  if (!original) return false;
  return (
    !!lesson.cancelled ||
    !!lesson.isSubstitutedSubject ||
    lesson.room !== original.room ||
    lesson.day !== original.day ||
    lesson.slot !== original.slot ||
    lessonSpan(lesson) !== lessonSpan(original)
  );
}

/**
 * What a change took the place of, such as the day and the periods of a moved
 * lesson: every label that reads differently for the original.
 */
export function replacedDetails(
  lesson: Lesson,
  original: Lesson,
  labels: readonly ((lesson: Lesson) => string)[],
): string {
  return labels
    .filter((label) => label(lesson) !== label(original))
    .map((label) => label(original))
    .join(', ');
}

/** When the lesson ends in the week starting on `weekStart`. */
function lessonEnd(
  lesson: Lesson,
  config: ScheduleConfig,
  weekStart: Date,
): Date {
  const end = addDays(weekStart, lesson.day - 1);
  end.setHours(0, lessonMinutes(config, lesson).end, 0, 0);
  return end;
}

/**
 * The week's changed lessons that have not ended by `now`, earliest first,
 * so a change that is over no longer calls for attention. Those of courses the
 * member does not take never do.
 */
export function upcomingChanges(
  lessons: readonly Lesson[],
  timesOf: (day: number) => ScheduleConfig,
  weekStart: Date,
  now: Date,
): Lesson[] {
  return lessons
    .filter(
      (lesson) =>
        isChanged(lesson) &&
        !lesson.outsideCourseSelection &&
        lessonEnd(lesson, timesOf(lesson.day), weekStart) > now,
    )
    .sort((a, b) => a.day - b.day || a.slot - b.slot);
}
