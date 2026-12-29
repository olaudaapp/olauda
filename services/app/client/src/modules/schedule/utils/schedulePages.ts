import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { DAYS_PER_WEEK, mondayOf, weekdayOf, weeksBetween } from './weekday';

/*
 * A schedule counts weeks from the Monday of the week it was opened in, so a
 * week keeps its number while the schedule stays open. Its pages count the
 * days from that Monday on, but only those with school are turned to. Which
 * ones these are can differ from week to week.
 */

/** The weekdays with school in a week, numbered from Monday = 1, in order. */
export type SchoolDaysOf = (week: number) => readonly number[];

/** The days of a schedule that is only one week, with an end on both sides. */
export const onlyWeek =
  (days: readonly number[]): SchoolDaysOf =>
  (week) =>
    week === 0 ? days : [];

export const weekStartOf = (firstMonday: Date, week: number): Date =>
  addDays(firstMonday, week * DAYS_PER_WEEK);

/** The date of a weekday in a week, whether or not there is school on it. */
export const dateOfDay = (firstMonday: Date, week: number, day: number): Date =>
  addDays(weekStartOf(firstMonday, week), day - 1);

export const pageOf = (week: number, day: number): number =>
  week * DAYS_PER_WEEK + day - 1;

export const weekOfPage = (page: number): number =>
  Math.floor(page / DAYS_PER_WEEK);

/** The weekday a page shows. */
export const dayOfPage = (page: number): number =>
  page - weekOfPage(page) * DAYS_PER_WEEK + 1;

export const dateOfPage = (firstMonday: Date, page: number): Date =>
  addDays(firstMonday, page);

export const pageOfDate = (firstMonday: Date, date: Date): number =>
  pageOf(weeksBetween(firstMonday, mondayOf(date)), weekdayOf(date));

/** Two timetables sharing a week can leave it without school, but not the next. */
const MAX_DAYS_APART = 3 * DAYS_PER_WEEK;

/** The page if it has school, or else the nearest one in a direction that has. */
export function schoolPageFrom(
  page: number,
  direction: 1 | -1,
  schoolDaysOf: SchoolDaysOf,
): number | null {
  for (let step = 0; step < MAX_DAYS_APART; step++) {
    const candidate = page + step * direction;
    const schoolDays = schoolDaysOf(weekOfPage(candidate));
    if (schoolDays.includes(dayOfPage(candidate))) return candidate;
  }
  return null;
}

/** The page before (-1) or after (1) another; null at an end. */
export const pageBeside = (
  page: number,
  direction: 1 | -1,
  schoolDaysOf: SchoolDaysOf,
): number | null => schoolPageFrom(page + direction, direction, schoolDaysOf);

/** The page of a weekday in a week, or of the last school day before it. */
export function pageInWeek(
  week: number,
  day: number,
  schoolDaysOf: SchoolDaysOf,
): number {
  const days = schoolDaysOf(week);
  return pageOf(week, days.findLast((other) => other <= day) ?? days[0] ?? day);
}

/** The week and weekday of a YYYY-MM-DD date; null if it is no date at all. */
export function dayOfDate(
  firstMonday: Date,
  date: string,
): { week: number; day: number } | null {
  const parsed = parseIsoDate(date);
  if (isoDate(parsed) !== date) return null;
  const page = pageOfDate(firstMonday, parsed);
  return { week: weekOfPage(page), day: dayOfPage(page) };
}
