import type { Holiday } from '@/modules/schedule/types';
import { holidayOn } from './holidays';
import { addDays, isoDate, mondayOf, parseIsoDate, weekdayOf } from './weekday';

/** Days in a row without school: weekends, holidays and days off alike. */
export interface FreeDays {
  /** YYYY-MM-DD, both ends included. */
  start: string;
  end: string;
  dayCount: number;
  /** How many of them would have had school. */
  schoolDaysOff: number;
}

/** Longer than any summer holidays, so a school without school days ends the search. */
const MAX_DAYS_EACH_WAY = 120;

/** A long weekend has at most four days in a row; more are holidays. */
const HOLIDAYS_MIN_DAYS = 5;

/** The run of free days a date lies in; null if there is school on it. */
export function freeDaysAround(
  date: Date,
  holidays: readonly Holiday[],
  schoolDays: readonly number[],
): FreeDays | null {
  const isSchoolDay = (day: Date) => schoolDays.includes(weekdayOf(day));
  const isFree = (day: Date) =>
    !isSchoolDay(day) || !!holidayOn(holidays, isoDate(day));
  if (!isFree(date)) return null;

  let start = date;
  let end = date;
  let dayCount = 1;
  let schoolDaysOff = isSchoolDay(date) ? 1 : 0;
  for (const step of [-1, 1]) {
    for (let distance = 1; distance <= MAX_DAYS_EACH_WAY; distance++) {
      const day = addDays(date, step * distance);
      if (!isFree(day)) break;
      if (step < 0) start = day;
      else end = day;
      dayCount++;
      if (isSchoolDay(day)) schoolDaysOff++;
    }
  }
  return {
    start: isoDate(start),
    end: isoDate(end),
    dayCount,
    schoolDaysOff,
  };
}

/** Whether the free days are holidays rather than a weekend or a day off. */
export const areHolidays = ({ dayCount, schoolDaysOff }: FreeDays): boolean =>
  schoolDaysOff > 0 && dayCount >= HOLIDAYS_MIN_DAYS;

const schoolStartAfter = ({ end }: FreeDays) => addDays(parseIsoDate(end), 1);

/** The Monday of the first week, from a date on, that has school left. */
export function schoolWeekFrom(
  date: Date,
  holidays: readonly Holiday[],
  schoolDays: readonly number[],
): Date {
  const freeDays = freeDaysAround(date, holidays, schoolDays);
  return mondayOf(freeDays ? schoolStartAfter(freeDays) : date);
}

const MS_PER_DAY = 86_400_000;

/** Days from a YYYY-MM-DD date until there is school again after the free days. */
export function daysUntilSchool(freeDays: FreeDays, today: string): number {
  const schoolStart = schoolStartAfter(freeDays);
  // Rounded, as a daylight saving shift makes one day an hour short or long.
  return Math.round(
    (schoolStart.getTime() - parseIsoDate(today).getTime()) / MS_PER_DAY,
  );
}
