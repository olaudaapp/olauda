import type { Substitution, Timetable } from '@/modules/schedule/types';
import { lessonsOfWeek } from './substitutions';
import { isoDate, mondayOf, weekdayOf } from './weekday';

/**
 * Tells whether a date shows any lesson, cancelled ones included, as a change
 * can move a lesson to another day of its week.
 */
export function lessonDays(
  timetable: Timetable,
  substitutions: readonly Substitution[],
): (date: Date) => boolean {
  const weekdaysByWeek = new Map<string, ReadonlySet<number>>();
  const weekdaysOf = (monday: string) => {
    let weekdays = weekdaysByWeek.get(monday);
    if (!weekdays) {
      const lessons = lessonsOfWeek(
        timetable,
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
