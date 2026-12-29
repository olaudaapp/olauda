import { computed } from 'vue';
import { useMinuteClock } from '@/common/composables/useMinuteClock';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { daysUntilSchoolHolidays } from '@/modules/schedule/utils/holidays';
import { useHolidays } from './useHolidays';

/**
 * The days until the group's next school holidays, looked for in this year and
 * the next. Unknown if there are none, such as without a location, or while
 * they are still loading.
 */
export function useSchoolHolidayCountdown() {
  const groupId = useGroupPageId();
  const now = useMinuteClock();
  const thisYear = now.value.getFullYear();

  const { holidays, isPending } = useHolidays(groupId, [
    thisYear,
    thisYear + 1,
  ]);

  return {
    daysToHolidays: computed(() =>
      daysUntilSchoolHolidays(holidays.value, now.value),
    ),
    /** Whether the countdown is as known as it gets, a failed load included. */
    isSettled: computed(() => !isPending.value),
  };
}
