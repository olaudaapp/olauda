import { computed } from 'vue';
import { useQueries } from '@tanstack/vue-query';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import {
  firstRecapDay,
  isDayOver,
  isRecapDay as isRecapDayIn,
  type RecapCalendar,
} from '@/modules/recap/utils/recapDays';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { holidaysQuery } from '@/modules/schedule/utils/scheduleQueries';
import { weekdayOf } from '@/modules/schedule/utils/weekday';

/** Which days the group's recap has, today among them once its lessons are over. */
export function useRecapCalendar(schedule: ReturnType<typeof useSchedule>) {
  const groupId = useGroupPageId();
  const { now, hasSchoolOn, minutesToday, todayWeek, scheduleOfWeek } =
    schedule;

  // Twelve weeks reach back into last year at most.
  const years = computed(() => [
    ...new Set([
      Number(firstRecapDay(now.value).slice(0, 4)),
      now.value.getFullYear(),
    ]),
  ]);
  const holidays = useQueries({
    queries: () => years.value.map((year) => holidaysQuery(groupId, year)),
  });

  const calendar = computed<RecapCalendar>(() => ({
    hasSchoolOn,
    holidays: holidays.value.flatMap(({ data }) => data ?? []),
    now: now.value,
    isTodayOver: isDayOver(
      minutesToday.value,
      scheduleOfWeek(todayWeek.value).dayEndMinutesByDay.get(
        weekdayOf(now.value),
      ) ?? null,
    ),
  }));

  return {
    calendar,
    loading: computed(
      () =>
        schedule.loadingLessons.value ||
        holidays.value.some(({ isPending }) => isPending),
    ),
    isRecapDay: (date: string) => isRecapDayIn(date, calendar.value),
  };
}
