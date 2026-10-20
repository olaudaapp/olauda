import type { Holiday } from '@/modules/schedule/types';
import { isoDate, parseIsoDate } from '@/modules/schedule/utils/weekday';

/** Days next to each other on the same holiday, which share one cell. */
export interface HolidayRun {
  firstDay: number;
  dayCount: number;
  holiday: Holiday;
}

// ISO dates sort like the days they name.
const covers = (holiday: Holiday, date: string) =>
  holiday.startDate <= date && date <= holiday.endDate;

/**
 * The holiday a YYYY-MM-DD date falls on. School holidays win over a public
 * holiday inside them, so their days read as one run.
 */
export function holidayOn(
  holidays: readonly Holiday[],
  date: string,
): Holiday | undefined {
  return (
    holidays.find(
      (holiday) => holiday.kind === 'school' && covers(holiday, date),
    ) ?? holidays.find((holiday) => covers(holiday, date))
  );
}

const MS_PER_DAY = 86_400_000;

/** Days from today until the next school holidays begin; null if none are known. */
export function daysUntilSchoolHolidays(
  holidays: readonly Holiday[],
  today: Date,
): number | null {
  const todayIso = isoDate(today);
  const nextStart = holidays
    .filter(
      (holiday) => holiday.kind === 'school' && holiday.startDate > todayIso,
    )
    .map((holiday) => holiday.startDate)
    .sort()[0];
  if (nextStart === undefined) return null;
  // Rounded, as a daylight saving shift makes one day an hour short or long.
  return Math.round(
    (parseIsoDate(nextStart).getTime() - parseIsoDate(todayIso).getTime()) /
      MS_PER_DAY,
  );
}

// The years around a run each list it, so equal runs may be separate objects.
const isSameHoliday = (a: Holiday, b: Holiday) =>
  a.kind === b.kind && a.startDate === b.startDate && a.endDate === b.endDate;

/** The holidays among the days, in order, each run of the same one joined. */
export function holidayRuns(
  days: readonly number[],
  holidayOf: (day: number) => Holiday | undefined,
): HolidayRun[] {
  const runs: HolidayRun[] = [];
  let previous: HolidayRun | undefined;
  days.forEach((day) => {
    const holiday = holidayOf(day);
    if (!holiday) {
      previous = undefined;
      return;
    }
    if (previous && isSameHoliday(previous.holiday, holiday)) {
      previous.dayCount += 1;
      return;
    }
    previous = { firstDay: day, dayCount: 1, holiday };
    runs.push(previous);
  });
  return runs;
}
