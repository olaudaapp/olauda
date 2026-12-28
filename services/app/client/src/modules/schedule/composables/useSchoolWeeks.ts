import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQueries } from '@tanstack/vue-query';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { Holiday } from '@/modules/schedule/types';
import { schoolWeekFrom } from '@/modules/schedule/utils/freeDays';
import { holidayOn, isSchoolHolidays } from '@/modules/schedule/utils/holidays';
import { holidaysQuery } from '@/modules/schedule/utils/scheduleQueries';
import {
  addDays,
  DAYS_PER_WEEK,
  isoDate,
  mondayOf,
} from '@/modules/schedule/utils/weekday';

/** No summer holidays last longer, so the first week lies within them. */
const LONGEST_HOLIDAYS_WEEKS = 14;

export interface SchoolWeek {
  /** YYYY-MM-DD */
  monday: string;
  /** "This week", or the days the group has school on. */
  label: string;
  /** What takes all of its school days; null if there is school on any. */
  holiday: Holiday | null;
}

/**
 * The next `count` weeks, from the first one that has school left: at the
 * weekend and in the holidays, that is the one people think of next. None
 * until the holidays loaded, or failed to.
 */
export function useSchoolWeeks(
  schoolDays: MaybeRefOrGetter<readonly number[]>,
  count: MaybeRefOrGetter<number>,
) {
  const { t, locale } = useI18n();
  const groupId = useGroupPageId();
  const today = new Date();

  const years = computed(() => {
    const weeksAhead = LONGEST_HOLIDAYS_WEEKS + toValue(count);
    const last = addDays(today, weeksAhead * DAYS_PER_WEEK).getFullYear();
    const first = today.getFullYear();
    return Array.from({ length: last - first + 1 }, (_, i) => first + i);
  });
  const results = useQueries({
    queries: () => years.value.map((year) => holidaysQuery(groupId, year)),
  });

  const format = computed(
    () =>
      new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long' }),
  );
  /** Over New Year `formatRange` would add both years, too long for a row. */
  const formatDays = (first: Date, last: Date) =>
    first.getFullYear() === last.getFullYear()
      ? format.value.formatRange(first, last)
      : `${format.value.format(first)} – ${format.value.format(last)}`;

  return computed<SchoolWeek[]>(() => {
    if (results.value.some(({ isPending }) => isPending)) return [];
    const holidays = results.value.flatMap(({ data }) => data ?? []);
    const days = toValue(schoolDays);
    const thisMonday = isoDate(mondayOf(today));
    const firstMonday = schoolWeekFrom(today, holidays, days);

    return Array.from({ length: toValue(count) }, (_, week) => {
      const start = addDays(firstMonday, week * DAYS_PER_WEEK);
      const monday = isoDate(start);
      const dates = days.map((day) => addDays(start, day - 1));
      const off = dates.flatMap(
        (date) => holidayOn(holidays, isoDate(date)) ?? [],
      );
      return {
        monday,
        label:
          monday === thisMonday
            ? t('schedule.ab_weeks.this_week')
            : formatDays(dates[0]!, dates.at(-1)!),
        holiday:
          off.length === dates.length
            ? (off.find(isSchoolHolidays) ?? off[0]!)
            : null,
      };
    });
  });
}
