import { addDays, daysBetween } from '@/common/utils/isoDate';

/** January 2024 starts on a Monday, so its first days line up with ours. */
const MONDAY_BASED_YEAR = 2024;

/** Every weekday, numbered from Monday = 1 as lessons name their day. */
export const WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];

/** The days a group has school on unless it chose others. */
export const DEFAULT_SCHOOL_DAYS: readonly number[] = [1, 2, 3, 4, 5];

/** How far into the week a date lies, from Monday = 0 to Sunday = 6. */
export function daysSinceMonday(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** The weekday a date falls on, numbered from Monday = 1. */
export function weekdayOf(date: Date): number {
  return daysSinceMonday(date) + 1;
}

/** The locale's name for a weekday numbered from Monday = 1. */
export function formatWeekday(
  day: number,
  locale: string,
  weekday: 'long' | 'short' = 'long',
): string {
  const date = new Date(Date.UTC(MONDAY_BASED_YEAR, 0, day, 12));
  return new Intl.DateTimeFormat(locale, { weekday }).format(date);
}

export const DAYS_PER_WEEK = 7;

/** Midnight at the start of the week the date lies in. */
export function mondayOf(date: Date): Date {
  const monday = addDays(date, -daysSinceMonday(date));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

/** Whole weeks from one Monday to another. */
export function weeksBetween(fromMonday: Date, toMonday: Date): number {
  return Math.round(daysBetween(fromMonday, toMonday) / DAYS_PER_WEEK);
}
