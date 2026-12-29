import { addDays, isoDate } from '@/common/utils/isoDate';
import { mondayOf } from './weekday';

/*
 * The month view counts months from year 0, so months add, compare and key a
 * list like numbers, across the turn of a year too.
 */

const MONTHS_PER_YEAR = 12;

export const monthIndexOf = (date: Date): number =>
  date.getFullYear() * MONTHS_PER_YEAR + date.getMonth();

/** Midnight of the month's first day. */
export const firstDayOfMonth = (month: number): Date =>
  new Date(Math.floor(month / MONTHS_PER_YEAR), month % MONTHS_PER_YEAR, 1);

/** The years the months are in, each once. */
export const yearsOfMonths = (months: readonly number[]): number[] => [
  ...new Set(months.map((month) => firstDayOfMonth(month).getFullYear())),
];

export interface MonthDay {
  date: Date;
  iso: string;
  /** False for a day of the month before or after, which only fills the week. */
  inMonth: boolean;
  /** False where only other weeks have school on the weekday. */
  hasSchool: boolean;
}

/** One row of the month view, with a day for each of its columns. */
export interface MonthWeek {
  /** The week's Monday as YYYY-MM-DD, which names the row within its month. */
  monday: string;
  days: MonthDay[];
}

/** A row of the month view: its month and its week within it. */
export interface MonthRow {
  month: number;
  monday: string;
}

/**
 * The weeks with a school day in the month, on the weekdays in `columns`. A
 * week running into the month before or after keeps all its days, those
 * outside the month marked, so it lines up with the same week in the other
 * month.
 */
export function schoolWeeksOf(
  month: number,
  columns: readonly number[],
  hasSchoolOn: (date: string) => boolean,
): MonthWeek[] {
  const nextMonth = firstDayOfMonth(month + 1);
  const weeks: MonthWeek[] = [];
  for (
    let monday = mondayOf(firstDayOfMonth(month));
    monday < nextMonth;
    monday = addDays(monday, 7)
  ) {
    const days = columns.map((day) => {
      const date = addDays(monday, day - 1);
      const iso = isoDate(date);
      return {
        date,
        iso,
        inMonth: monthIndexOf(date) === month,
        hasSchool: hasSchoolOn(iso),
      };
    });
    if (days.some((day) => day.inMonth && day.hasSchool)) {
      weeks.push({ monday: isoDate(monday), days });
    }
  }
  return weeks;
}

/** The row a school day sits in, within its own month. */
export const monthRowOf = (date: Date): MonthRow => ({
  month: monthIndexOf(date),
  monday: isoDate(mondayOf(date)),
});
