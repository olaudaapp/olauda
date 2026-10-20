import { computed } from 'vue';
import { useQueries } from '@tanstack/vue-query';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { daysUntilSchoolHolidays } from '@/modules/schedule/utils/holidays';
import { holidaysQuery } from '@/modules/schedule/utils/scheduleQueries';

/**
 * The days until the next school holidays where the group's school is,
 * looked for in this year and the next. Unknown without a location, or while
 * it is still loading.
 */
export function useSchoolHolidayCountdown() {
  const groupId = useGroupPageId();
  const { findGroup } = useGroups();

  const hasHolidayRegion = computed(() => !!findGroup(groupId)?.holidayRegion);
  const thisYear = new Date().getFullYear();

  const results = useQueries({
    queries: () =>
      hasHolidayRegion.value
        ? [thisYear, thisYear + 1].map((year) => holidaysQuery(groupId, year))
        : [],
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
