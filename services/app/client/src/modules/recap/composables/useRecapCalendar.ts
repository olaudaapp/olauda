import { computed } from 'vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import {
  firstRecapDay,
  isDayOver,
  isRecapDay as isRecapDayIn,
  type RecapCalendar,
} from '@/modules/recap/utils/recapDays';
import { useHolidays } from '@/modules/schedule/composables/useHolidays';
import type { useSchedule } from '@/modules/schedule/composables/useSchedule';
import { weekdayOf } from '@/modules/schedule/utils/weekday';

/** Which days the group's recap has, today among them once its lessons are over. */
export function useRecapCalendar(schedule: ReturnType<typeof useSchedule>) {
  const groupId = useGroupPageId();
  const { now, hasSchoolOn, minutesToday, todayWeek, scheduleOfWeek } =
    schedule;

  // Twelve weeks reach back into last year at most.
  const { holidays, isPending: loadingHolidays } = useHolidays(groupId, () => [
    Number(firstRecapDay(now.value).slice(0, 4)),
    now.value.getFullYear(),
  ]);

  const calendar = computed<RecapCalendar>(() => ({
    hasSchoolOn,
    holidays: holidays.value,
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
      () => schedule.loadingLessons.value || loadingHolidays.value,
    ),
    isRecapDay: (date: string) => isRecapDayIn(date, calendar.value),
  };
}
