import { schoolDayOf } from './dueDate';

const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;
const MONDAY = 1;
const DAY_BEFORE_YESTERDAY_OFFSET = 2;

/** The part of the list a task falls into by when it is due. */
export type DueSection =
  | {
      kind:
        | 'last_week'
        | 'yesterday'
        | 'today'
        | 'tomorrow'
        | 'this_week'
        | 'next_week'
        | 'later_this_month';
    }
  | { kind: 'month'; year: number; month: number };

type WeekInfo = { firstDay: number };
type LocaleWithWeekInfo = Intl.Locale & {
  getWeekInfo?: () => WeekInfo;
  weekInfo?: WeekInfo;
};

/** 0 for Sunday through 6 for Saturday, falling back to Monday. */
export function firstDayOfWeek(locale: string): number {
  const intlLocale = new Intl.Locale(locale) as LocaleWithWeekInfo;
  const weekInfo = intlLocale.getWeekInfo?.() ?? intlLocale.weekInfo;
  return (weekInfo?.firstDay ?? MONDAY) % DAYS_PER_WEEK;
}

/** A YYYY-MM-DD calendar day as midnight UTC, so every day is 24 hours. */
function calendarDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/**
 * The school calendar day of an instant as midnight UTC of that date, so its
 * UTC fields read the day in the group's time zone and days are all 24 hours.
 */
function schoolDate(instant: Date, timeZone: string): Date {
  return calendarDate(schoolDayOf(instant, timeZone));
}

/**
 * The date section a YYYY-MM-DD school calendar day falls into relative to
 * `nowInstant` in the group's time zone.
 */
export function dueSectionOfDay(
  day: string,
  nowInstant: Date,
  weekStart: number,
  timeZone: string,
): DueSection {
  const dueDate = calendarDate(day);
  const now = schoolDate(nowInstant, timeZone);
  const daysAhead = (dueDate.getTime() - now.getTime()) / MS_PER_DAY;
  if (daysAhead === 0) return { kind: 'today' };
  if (daysAhead === 1) return { kind: 'tomorrow' };
  if (daysAhead === -1) return { kind: 'yesterday' };

  // Anchored on the day before yesterday, so on a Monday it is still last week.
  const daysIntoAnchorWeek =
    (now.getUTCDay() -
      DAY_BEFORE_YESTERDAY_OFFSET -
      weekStart +
      2 * DAYS_PER_WEEK) %
    DAYS_PER_WEEK;
  if (
    daysAhead <= -DAY_BEFORE_YESTERDAY_OFFSET &&
    daysAhead >= -DAY_BEFORE_YESTERDAY_OFFSET - daysIntoAnchorWeek
  ) {
    return { kind: 'last_week' };
  }

  const daysIntoWeek =
    (now.getUTCDay() - weekStart + DAYS_PER_WEEK) % DAYS_PER_WEEK;
  const daysUntilNextWeek = DAYS_PER_WEEK - daysIntoWeek;
  if (daysAhead > 0 && daysAhead < daysUntilNextWeek) {
    return { kind: 'this_week' };
  }
  if (
    daysAhead >= daysUntilNextWeek &&
    daysAhead < daysUntilNextWeek + DAYS_PER_WEEK
  ) {
    return { kind: 'next_week' };
  }
  // Past tasks earlier this month already take the month's name, and the list
  // runs from them through the coming weeks, so the rest of the month needs a
  // name of its own to not open a second section of the same name.
  const isThisMonth =
    dueDate.getUTCFullYear() === now.getUTCFullYear() &&
    dueDate.getUTCMonth() === now.getUTCMonth();
  if (daysAhead > 0 && isThisMonth) return { kind: 'later_this_month' };
  return {
    kind: 'month',
    year: dueDate.getUTCFullYear(),
    month: dueDate.getUTCMonth(),
  };
}

export function dueSectionOf(
  dueInstant: Date,
  nowInstant: Date,
  weekStart: number,
  timeZone: string,
): DueSection {
  return dueSectionOfDay(
    schoolDayOf(dueInstant, timeZone),
    nowInstant,
    weekStart,
    timeZone,
  );
}

export function dueSectionKey(section: DueSection): string {
  return section.kind === 'month'
    ? `${section.year}-${section.month}`
    : section.kind;
}

/** The month's name, with its year once it is not the current one. */
export function formatSectionMonth(
  section: Extract<DueSection, { kind: 'month' }>,
  locale: string,
  now: Date,
  timeZone: string,
): string {
  const showsYear = section.year !== schoolDate(now, timeZone).getUTCFullYear();
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: showsYear ? 'numeric' : undefined,
  }).format(new Date(section.year, section.month));
}
