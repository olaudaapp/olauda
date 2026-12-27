import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQueries } from '@tanstack/vue-query';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { Lesson } from '@/modules/schedule/types';
import { lessonDays } from '@/modules/schedule/utils/lessonDays';
import { firstDayOfMonth } from '@/modules/schedule/utils/monthWeeks';
import { substitutionsQuery } from '@/modules/schedule/utils/scheduleQueries';
import { isoDate, mondayOf } from '@/modules/schedule/utils/weekday';

/**
 * Whether a date in the months has lessons, undefined until the timetable has
 * loaded. The changes come per year and count once they are there, as they
 * rarely move a lesson to another day.
 */
export function useScheduleMonthLessons(
  months: MaybeRefOrGetter<readonly number[]>,
  lessons: MaybeRefOrGetter<readonly Lesson[] | undefined>,
) {
  const groupId = useGroupPageId();

  const years = computed(() => [
    ...new Set(
      toValue(months).map((month) => firstDayOfMonth(month).getFullYear()),
    ),
  ]);

  const results = useQueries({
    queries: () =>
      years.value.map((year) =>
        substitutionsQuery(groupId, {
          from: isoDate(mondayOf(new Date(year, 0, 1))),
          to: isoDate(mondayOf(new Date(year, 11, 31))),
        }),
      ),
  });

  const hasLessons = computed(() => {
    const known = toValue(lessons);
    return (
      known &&
      lessonDays(
        known,
        results.value.flatMap((result) => result.data ?? []),
      )
    );
  });

  return (date: Date): boolean | undefined => hasLessons.value?.(date);
}
