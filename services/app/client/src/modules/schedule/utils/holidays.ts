import type { Holiday } from '@/modules/schedule/types';
import {
  addDays,
  DAYS_PER_WEEK,
  isoDate,
  parseIsoDate,
  weekdayOf,
} from '@/modules/schedule/utils/weekday';
import type { MonthDay, MonthWeek } from './monthWeeks';

// ISO dates sort like the days they name.
const covers = (holiday: Holiday, date: string) =>
  holiday.startDate <= date && date <= holiday.endDate;

/**
 * The holiday a YYYY-MM-DD date falls on. A day off the group added goes ahead
 * of what its region has, and school holidays win over a public holiday inside
 * them, so their days read as one run.
 */
export function holidayOn(
  holidays: readonly Holiday[],
  date: string,
): Holiday | undefined {
  const onDate = holidays.filter((holiday) => covers(holiday, date));
  return (
    onDate.find((holiday) => holiday.addedByGroup) ??
    onDate.find((holiday) => holiday.kind === 'school') ??
    onDate[0]
  );
}

/** Whether the holiday takes any school, rather than lying on days without it. */
export function takesSchool(
  { startDate, endDate }: Pick<Holiday, 'startDate' | 'endDate'>,
  schoolDays: readonly number[],
): boolean {
  let day = parseIsoDate(startDate);
  // After a week, every weekday has had its turn.
  for (let count = 0; count < DAYS_PER_WEEK; count++) {
    if (isoDate(day) > endDate) return false;
    if (schoolDays.includes(weekdayOf(day))) return true;
    day = addDays(day, 1);
  }
  return false;
}

const MS_PER_DAY = 86_400_000;

/** Days from one YYYY-MM-DD date to another. */
export const daysBetween = (from: string, to: string) =>
  // Rounded, as a daylight saving shift makes one day an hour short or long.
  Math.round(
    (parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / MS_PER_DAY,
  );

/** No holidays last longer, so no search for school has to look further. */
const LONGEST_HOLIDAYS_DAYS = 100;

/** Whether a YYYY-MM-DD date is the first day with school since another one. */
export function isFirstSchoolDaySince(
  since: string,
  date: string,
  schoolDays: readonly number[],
  holidays: readonly Holiday[],
): boolean {
  if (date < since || daysBetween(since, date) > LONGEST_HOLIDAYS_DAYS) {
    return false;
  }
  const hasSchool = (day: Date) =>
    schoolDays.includes(weekdayOf(day)) && !holidayOn(holidays, isoDate(day));
  let first = parseIsoDate(since);
  while (isoDate(first) < date && !hasSchool(first)) first = addDays(first, 1);
  return isoDate(first) === date && hasSchool(first);
}

/** School holidays at least a week long count down; shorter ones don't. */
const COUNTDOWN_MIN_DAYS = 5;

const dayCountOf = (holiday: Holiday) =>
  daysBetween(holiday.startDate, holiday.endDate) + 1;

/** Whether they are what a school calls its holidays, unlike a study day the group added. */
export const isSchoolHolidays = (holiday: Holiday) =>
  holiday.kind === 'school' &&
  (!holiday.addedByGroup || dayCountOf(holiday) >= COUNTDOWN_MIN_DAYS);

/** Days from today until the next school holidays begin; null if none are known. */
export function daysUntilSchoolHolidays(
  holidays: readonly Holiday[],
  today: Date,
): number | null {
  const todayIso = isoDate(today);
  const nextStart = holidays
    .filter(
      (holiday) => isSchoolHolidays(holiday) && holiday.startDate > todayIso,
    )
    .map((holiday) => holiday.startDate)
    .sort()[0];
  return nextStart === undefined ? null : daysBetween(todayIso, nextStart);
}

/** Days until school holidays begin, or once they have, until school starts. */
export interface HolidayCountdown {
  until: 'holidays' | 'school';
  days: number;
}

/** The first of the school days, numbered from Monday = 1, after a date. */
function schoolDayAfter(date: string, schoolDays: readonly number[]): Date {
  let day = addDays(parseIsoDate(date), 1);
  for (let skipped = 0; skipped < DAYS_PER_WEEK; skipped++) {
    if (schoolDays.includes(weekdayOf(day))) break;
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
  if (holiday.kind !== 'school' || dayCountOf(holiday) < COUNTDOWN_MIN_DAYS) {
    return null;
  }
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

/** How a day off's band meets one side of its cell in the month view. */
export type HolidayBandEdge = 'round' | 'join' | 'cutoff' | 'fade';

/** A day off in the month view and how its band meets both sides. */
export interface MonthHoliday {
  holiday: Holiday;
  start: HolidayBandEdge;
  end: HolidayBandEdge;
  /** The holiday's first visible day in its row, which carries its name. */
  isNamed: boolean;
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
    const holidayOfDay = days.map((day) =>
      day.hasSchool ? holidayOn(holidays, day.iso) : undefined,
    );
    // The school days right before and after the row's own.
    const lastOfPreviousWeek = addDays(days.at(-1)!.date, -DAYS_PER_WEEK);
    const firstOfNextWeek = addDays(days[0]!.date, DAYS_PER_WEEK);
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
        start: edgeFor(previous, holidayOfDay[index - 1], lastOfPreviousWeek),
        end: edgeFor(next, holidayOfDay[index + 1], firstOfNextWeek),
        isNamed: !(previous?.inMonth && holidayOfDay[index - 1] === holiday),
      });
    });
  });
  return byDate;
}
