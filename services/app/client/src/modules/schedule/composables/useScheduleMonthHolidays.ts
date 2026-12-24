import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQueries } from '@tanstack/vue-query';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { firstDayOfMonth } from '@/modules/schedule/utils/monthWeeks';
import { holidaysQuery } from '@/modules/schedule/utils/scheduleQueries';

/**
 * The group's days off in the years the months touch. The months show without
 * them while they load, or if they fail to, as they only mark the days.
 */
export function useScheduleMonthHolidays(
  months: MaybeRefOrGetter<readonly number[]>,
) {
  const groupId = useGroupPageId();

  const years = computed(() => [
    ...new Set(
      toValue(months).map((month) => firstDayOfMonth(month).getFullYear()),
    ),
  ]);

  const results = useQueries({
    queries: () => years.value.map((year) => holidaysQuery(groupId, year)),
  });

  return computed(() => results.value.flatMap((result) => result.data ?? []));
}
