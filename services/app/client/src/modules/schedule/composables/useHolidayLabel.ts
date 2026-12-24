import type { Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Holiday } from '@/modules/schedule/types';
import { localizedName } from '@/common/utils/localizedName';
import { holidayCountdown } from '@/modules/schedule/utils/holidays';

export interface HolidayLabel {
  name: string;
  /** The holiday's kind, or how long until it begins or school starts. */
  detail: string;
  addedByGroup: boolean;
}

/** How a holiday reads in the schedule, counting down from now. */
export function useHolidayLabel(
  now: Ref<Date>,
  schoolDays: Ref<readonly number[]>,
) {
  const { t, locale } = useI18n();

  /** Long school holidays count down from today; anything else names its kind. */
  const holidayDetail = (holiday: Holiday) => {
    const countdown = holidayCountdown(holiday, now.value, schoolDays.value);
    if (!countdown) {
      return holiday.addedByGroup
        ? t('schedule.days_off.no_school')
        : t(`schedule.holiday_kinds.${holiday.kind}`);
    }
    return countdown.until === 'holidays'
      ? t('schedule.holiday_starts_in', countdown.days)
      : t('schedule.school_starts_in', countdown.days);
  };

  const holidayLabel = (holiday: Holiday): HolidayLabel => ({
    name: localizedName(holiday.name, locale.value),
    detail: holidayDetail(holiday),
    addedByGroup: holiday.addedByGroup,
  });

  return { holidayLabel };
}
