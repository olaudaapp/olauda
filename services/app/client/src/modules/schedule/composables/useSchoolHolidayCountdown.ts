import { computed } from 'vue';
import { useQueries } from '@tanstack/vue-query';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { daysUntilSchoolHolidays } from '@/modules/schedule/utils/holidays';
import { holidaysQuery } from '@/modules/schedule/utils/scheduleQueries';

/**
 * The days until the group's next school holidays, looked for in this year and
 * the next. Unknown if there are none, such as without a location, or while
 * they are still loading.
 */
export function useSchoolHolidayCountdown() {
  const groupId = useGroupPageId();
  const thisYear = new Date().getFullYear();

  const results = useQueries({
    queries: [thisYear, thisYear + 1].map((year) =>
      holidaysQuery(groupId, year),
    ),
  });

  /** Whether the countdown is as known as it gets, a failed load included. */
  const isSettled = computed(() =>
    results.value.every((result) => !result.isPending),
  );

  const daysToHolidays = computed(() =>
    daysUntilSchoolHolidays(
      results.value.flatMap((result) => result.data ?? []),
      new Date(),
    ),
  );

  return { daysToHolidays, isSettled };
}
