import type { Holiday } from '@/modules/schedule/types';
import {
  addDays,
  DAYS_PER_WEEK,
  daysSinceMonday,
  isoDate,
  parseIsoDate,
} from '@/modules/schedule/utils/weekday';
import type { MonthDay, MonthWeek } from './monthWeeks';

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

/** How a day off's band meets one side of its cell in the month view. */
export type HolidayBandEdge = 'round' | 'join' | 'cutoff' | 'fade';

/** A day off in the month view, how its band meets both sides, and whether it starts a visible run in its row. */
export interface MonthHoliday {
  holiday: Holiday;
  start: HolidayBandEdge;
  end: HolidayBandEdge;
  /** First visible day off of a connected group in its row, which carries the label. */
  startsRowRun: boolean;
}

/**
 * The days off among a month's school days, by YYYY-MM-DD date. Days off next
 * to each other join whichever holidays they fall on, as no school runs on
 * through them. A streak crossing into an adjacent week meets the row's edge
 * with a cutoff; one broken up mid-week by the month fades out into the hidden day.
 */
export function monthHolidaysOf(
  weeks: readonly MonthWeek[],
  holidays: readonly Holiday[],
): Map<string, MonthHoliday> {
  const byDate = new Map<string, MonthHoliday>();
  weeks.forEach(({ days }) => {
    const holidayOfDay = days.map((day) => holidayOn(holidays, day.iso));
    const edgeFor = (
      neighbor: MonthDay | undefined,
      neighborHoliday: Holiday | undefined,
      adjacentWeekDay: Date,
    ): HolidayBandEdge => {
      if (neighbor) {
        if (!neighborHoliday) return 'round';
        return neighbor.inMonth ? 'join' : 'fade';
      }
      return holidayOn(holidays, isoDate(adjacentWeekDay)) ? 'cutoff' : 'round';
    };

    days.forEach((day, index) => {
      const holiday = holidayOfDay[index];
      if (!day.inMonth || !holiday) return;
      const previous = days[index - 1];
      const next = days[index + 1];
      byDate.set(day.iso, {
        holiday,
        start: edgeFor(
          previous,
          holidayOfDay[index - 1],
          addDays(day.date, -3),
        ),
        end: edgeFor(next, holidayOfDay[index + 1], addDays(day.date, 3)),
        startsRowRun: !(previous?.inMonth && holidayOfDay[index - 1]),
      });
    });
  });
  return byDate;
}
