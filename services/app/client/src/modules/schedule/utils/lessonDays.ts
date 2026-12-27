import type { Lesson, Substitution } from '@/modules/schedule/types';
import { withSubstitutions } from './substitutions';
import { isoDate, mondayOf, weekdayOf } from './weekday';

const weekdaysOf = (lessons: readonly Lesson[]): ReadonlySet<number> =>
  new Set(lessons.map(({ day }) => day));

/**
 * Tells whether a date shows any lesson, cancelled ones included, as a change
 * can move a lesson to another day of its week.
 */
export function lessonDays(
  lessons: readonly Lesson[],
  substitutions: readonly Substitution[],
): (date: Date) => boolean {
  const regularDays = weekdaysOf(lessons);
  const changedWeeks = new Map(
    [...new Set(substitutions.map(({ weekStart }) => weekStart))].map(
      (monday) => [
        monday,
        weekdaysOf(
          withSubstitutions(
            lessons,
            substitutions.filter(({ weekStart }) => weekStart === monday),
          ),
        ),
      ],
    ),
  );
  return (date) =>
    (changedWeeks.get(isoDate(mondayOf(date))) ?? regularDays).has(
      weekdayOf(date),
    );
}
