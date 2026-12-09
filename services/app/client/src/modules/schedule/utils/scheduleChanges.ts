import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import { lessonMinutes } from './slotTimes';
import { addDays } from './weekday';

/** Whether its change turns the lesson out differently: cancelled, another subject or another room. */
function isChanged({
  _original,
  cancelled,
  isSubstitutedSubject,
  room,
}: Lesson): boolean {
  if (!_original) return false;
  return !!cancelled || !!isSubstitutedSubject || room !== _original.room;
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
 * so a change that is over no longer calls for attention.
 */
export function upcomingChanges(
  lessons: readonly Lesson[],
  config: ScheduleConfig,
  weekStart: Date,
  now: Date,
): Lesson[] {
  return lessons
    .filter(
      (lesson) =>
        isChanged(lesson) && lessonEnd(lesson, config, weekStart) > now,
    )
    .sort((a, b) => a.day - b.day || a.slot - b.slot);
}
