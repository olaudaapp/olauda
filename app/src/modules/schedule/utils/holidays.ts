import type { Holiday } from '@/modules/schedule/types';
import {
  addDays,
  DAYS_PER_WEEK,
  daysSinceMonday,
  isoDate,
  parseIsoDate,
} from '@/modules/schedule/utils/weekday';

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

/** Days from one YYYY-MM-DD date to another. */
const daysBetween = (from: string, to: string) =>
  // Rounded, as a daylight saving shift makes one day an hour short or long.
  Math.round(
    (parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / MS_PER_DAY,
  );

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
  return nextStart === undefined ? null : daysBetween(todayIso, nextStart);
}

/** School holidays at least a week long count down; shorter ones don't. */
const COUNTDOWN_MIN_DAYS = 5;

/** Days until school holidays begin, or once they have, until school starts. */
export interface HolidayCountdown {
  until: 'holidays' | 'school';
  days: number;
}

/** The first of the school days, numbered from Monday = 1, after a date. */
function schoolDayAfter(date: string, schoolDays: readonly number[]): Date {
  let day = addDays(parseIsoDate(date), 1);
  for (let skipped = 0; skipped < DAYS_PER_WEEK; skipped++) {
    if (schoolDays.includes(daysSinceMonday(day) + 1)) break;
    day = addDays(day, 1);
  }
  return day;
}

/**
 * How far long school holidays are from today: until they begin, or while
 * they last, until the first school day after them. Null for public holidays,
 * short school holidays and those already over.
 */
export function holidayCountdown(
  holiday: Holiday,
  today: Date,
  schoolDays: readonly number[],
): HolidayCountdown | null {
  const dayCount = daysBetween(holiday.startDate, holiday.endDate) + 1;
  if (holiday.kind !== 'school' || dayCount < COUNTDOWN_MIN_DAYS) return null;
  const todayIso = isoDate(today);
  if (todayIso < holiday.startDate) {
    return {
      until: 'holidays',
      days: daysBetween(todayIso, holiday.startDate),
    };
  }
  if (todayIso > holiday.endDate) return null;
  const schoolStart = isoDate(schoolDayAfter(holiday.endDate, schoolDays));
  return { until: 'school', days: daysBetween(todayIso, schoolStart) };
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
