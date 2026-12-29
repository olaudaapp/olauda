import type { Schedule, Substitution } from '@/modules/schedule/types';
import { lessonsOfWeek } from './substitutions';
import { isoDate } from '@/common/utils/isoDate';
import { mondayOf, weekdayOf } from './weekday';

/**
 * Tells whether a date shows any lesson, cancelled ones included, as a change
 * can move a lesson to another day of its week.
 */
export function lessonDays(
  schedule: Schedule,
  substitutions: readonly Substitution[],
): (date: Date) => boolean {
  const weekdaysByWeek = new Map<string, ReadonlySet<number>>();
  const weekdaysOf = (monday: string) => {
    let weekdays = weekdaysByWeek.get(monday);
    if (!weekdays) {
      const lessons = lessonsOfWeek(
        schedule,
        monday,
        substitutions.filter(({ weekStart }) => weekStart === monday),
      );
      weekdays = new Set(lessons.map(({ day }) => day));
      weekdaysByWeek.set(monday, weekdays);
    }
    return weekdays;
  };
  return (date) => weekdaysOf(isoDate(mondayOf(date))).has(weekdayOf(date));
}
