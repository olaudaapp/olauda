import type { Holiday } from '@/modules/schedule/types';
import { holidayOn } from '@/modules/schedule/utils/holidays';
import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { DAYS_PER_WEEK, mondayOf } from '@/modules/schedule/utils/weekday';

/**
 * How many weeks before this one the recap reaches back. A group can have its
 * tasks and schedule changes deleted after 90 days, so a day before that would
 * show less than there was.
 */
export const RECAP_WEEKS_BACK = 12;

/** When a day without lessons to tell counts as over, in minutes since midnight. */
const EVENING_START_MINUTES = 18 * 60;

/** What tells which days the recap has. */
export interface RecapCalendar {
  /** Whether a YYYY-MM-DD date has school on its weekday, holidays aside. */
  hasSchoolOn: (date: string) => boolean;
  holidays: readonly Holiday[];
  now: Date;
  /** Whether today's lessons are over, as the recap covers whole days only. */
  isTodayOver: boolean;
}

/** Whether a school day is over once its last lesson ends, at `dayEnd`. */
export const isDayOver = (minutesToday: number, dayEnd: number | null) =>
  minutesToday >= (dayEnd ?? EVENING_START_MINUTES);

/** The Monday the recap reaches back to. */
export const firstRecapDay = (now: Date) =>
  isoDate(addDays(mondayOf(now), -RECAP_WEEKS_BACK * DAYS_PER_WEEK));

/** Whether a YYYY-MM-DD date is a school day that is over. */
export function isRecapDay(
  date: string,
  { hasSchoolOn, holidays, now, isTodayOver }: RecapCalendar,
): boolean {
  const today = isoDate(now);
  return (
    (date < today || (date === today && isTodayOver)) &&
    date >= firstRecapDay(now) &&
    hasSchoolOn(date) &&
    !holidayOn(holidays, date)
  );
}

/**
 * The last day the recap has, the one most likely missed: with lessons if any
 * had some. Null in a group without a school day yet.
 */
export function lastRecapDay(
  calendar: RecapCalendar,
  hasLessonsOn: (date: string) => boolean,
): string | null {
  const first = firstRecapDay(calendar.now);
  let lastWithoutLessons: string | null = null;
  for (let day = calendar.now; isoDate(day) >= first; day = addDays(day, -1)) {
    const date = isoDate(day);
    if (!isRecapDay(date, calendar)) continue;
    if (hasLessonsOn(date)) return date;
    lastWithoutLessons ??= date;
  }
  return lastWithoutLessons;
}

/** The days a link asks for, in order; anything that is no date is left out. */
export function recapDaysOf(query: unknown): string[] {
  if (typeof query !== 'string') return [];
  const dates = query
    .split(',')
    .filter((date) => isoDate(parseIsoDate(date)) === date);
  return [...new Set(dates)].sort();
}

/** The days with one more, or without it if it was among them. */
export const toggleRecapDay = (days: readonly string[], day: string) =>
  days.includes(day)
    ? days.filter((other) => other !== day)
    : [...days, day].sort();
