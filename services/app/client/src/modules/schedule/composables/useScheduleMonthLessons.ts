import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQueries } from '@tanstack/vue-query';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { Schedule } from '@/modules/schedule/types';
import { lessonDays } from '@/modules/schedule/utils/lessonDays';
import { yearsOfMonths } from '@/modules/schedule/utils/monthWeeks';
import { substitutionsQuery } from '@/modules/schedule/utils/scheduleQueries';
import { isoDate } from '@/common/utils/isoDate';
import { mondayOf } from '@/modules/schedule/utils/weekday';

/**
 * Whether a date in the months has lessons, undefined until the schedule has
 * loaded. The changes come per year and count once they are there, as they
 * rarely move a lesson to another day.
 */
export function useScheduleMonthLessons(
  months: MaybeRefOrGetter<readonly number[]>,
  schedule: MaybeRefOrGetter<Schedule | undefined>,
) {
  const groupId = useGroupPageId();

  const results = useQueries({
    queries: () =>
      yearsOfMonths(toValue(months)).map((year) =>
        substitutionsQuery(groupId, {
          from: isoDate(mondayOf(new Date(year, 0, 1))),
          to: isoDate(mondayOf(new Date(year, 11, 31))),
        }),
      ),
  });

  const hasLessons = computed(() => {
    const known = toValue(schedule);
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
