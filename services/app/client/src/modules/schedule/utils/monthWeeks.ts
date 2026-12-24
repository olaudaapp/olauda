import { addDays, isoDate, mondayOf } from './weekday';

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

export interface MonthDay {
  date: Date;
  iso: string;
  /** False for a day of the month before or after, which only fills the week. */
  inMonth: boolean;
}

/** One row of the month view, a week's school days. */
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
 * The weeks with a school day in the month. A week running into the month
 * before or after keeps all its days, those outside the month marked, so it
 * lines up with the same week in the other month.
 */
export function schoolWeeksOf(
  month: number,
  schoolDays: readonly number[],
): MonthWeek[] {
  const nextMonth = firstDayOfMonth(month + 1);
  const weeks: MonthWeek[] = [];
  for (
    let monday = mondayOf(firstDayOfMonth(month));
    monday < nextMonth;
    monday = addDays(monday, 7)
  ) {
    const days = schoolDays.map((day) => {
      const date = addDays(monday, day - 1);
      return {
        date,
        iso: isoDate(date),
        inMonth: monthIndexOf(date) === month,
      };
    });
    if (days.some((day) => day.inMonth)) {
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
