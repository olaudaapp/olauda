import {
  DAYS_PER_WEEK,
  addDays,
  isoDate,
  mondayOf,
  parseIsoDate,
  weekdayOf,
  weeksBetween,
} from './weekday';

/*
 * A schedule counts weeks from the Monday of the week it was opened in, so a
 * week keeps its number while the schedule stays open. Pages count school
 * days the same way, each week holding one page per school day: `schoolDays`,
 * the group's weekdays with school in order.
 */

export const weekStartOf = (firstMonday: Date, week: number): Date =>
  addDays(firstMonday, week * DAYS_PER_WEEK);

/** The date of a weekday in a week, whether or not there is school on it. */
export const dateOfDay = (firstMonday: Date, week: number, day: number): Date =>
  addDays(weekStartOf(firstMonday, week), day - 1);

export const weekOfPage = (
  page: number,
  schoolDays: readonly number[],
): number => Math.floor(page / schoolDays.length);

export const pageOf = (
  week: number,
  dayIndex: number,
  schoolDays: readonly number[],
): number => week * schoolDays.length + dayIndex;

/** The school day a page shows. */
export function dayOfPage(page: number, schoolDays: readonly number[]): number {
  const week = weekOfPage(page, schoolDays);
  return schoolDays[page - pageOf(week, 0, schoolDays)]!;
}

export const dateOfPage = (
  firstMonday: Date,
  page: number,
  schoolDays: readonly number[],
): Date =>
  dateOfDay(
    firstMonday,
    weekOfPage(page, schoolDays),
    dayOfPage(page, schoolDays),
  );

/** The page showing a date; a day without school shows the next one with it. */
export function pageOfDate(
  firstMonday: Date,
  date: Date,
  schoolDays: readonly number[],
): number {
  const week = weeksBetween(firstMonday, mondayOf(date));
  const weekday = weekdayOf(date);
  const dayIndex = schoolDays.findIndex((day) => day >= weekday);
  return dayIndex === -1
    ? pageOf(week + 1, 0, schoolDays)
    : pageOf(week, dayIndex, schoolDays);
}

/** The school day a YYYY-MM-DD date names; null for any other day or no date at all. */
export function schoolDayOfDate(
  firstMonday: Date,
  date: string,
  schoolDays: readonly number[],
): { week: number; day: number } | null {
  const parsed = parseIsoDate(date);
  const day = weekdayOf(parsed);
  if (isoDate(parsed) !== date || !schoolDays.includes(day)) return null;
  return { week: weeksBetween(firstMonday, mondayOf(parsed)), day };
}
