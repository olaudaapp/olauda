export const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;

/**
 * Within half a year either way, day and month alone name exactly one date,
 * so the year can go and the weekday can take its place.
 */
const RECENT_WINDOW_DAYS = 182;

export type DueDateNameLength = 'short' | 'long';

const DUE_DATE_OPTIONS = {
  short: { weekday: 'short', day: 'numeric', month: 'short' },
  long: { weekday: 'long', day: 'numeric', month: 'long' },
  /** Beyond the recent window. */
  numeric: { day: 'numeric', month: 'numeric', year: 'numeric' },
  weekday: { weekday: 'long' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

/**
 * Languages where an abbreviated weekday's period already separates it from
 * the date, making the comma Intl adds after it redundant.
 */
const COMMALESS_WEEKDAY_LANGUAGES = new Set(['de']);

// Search formats both the current list and the archive in one pass.
const dueDateFormats = new Map<string, Intl.DateTimeFormat>();

function dueDateFormat(
  locale: string,
  style: keyof typeof DUE_DATE_OPTIONS,
  timeZone: string,
) {
  const key = `${locale}:${style}:${timeZone}`;
  let format = dueDateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      ...DUE_DATE_OPTIONS[style],
      timeZone,
    });
    dueDateFormats.set(key, format);
  }
  return format;
}

function formatRecentDueDate(
  dueDate: Date,
  locale: string,
  nameLength: DueDateNameLength,
  timeZone: string,
): string {
  const format = dueDateFormat(locale, nameLength, timeZone);
  if (!COMMALESS_WEEKDAY_LANGUAGES.has(locale.split('-')[0]!.toLowerCase())) {
    return format.format(dueDate);
  }
  return format
    .formatToParts(dueDate)
    .map((part, index, parts) => {
      const previous = parts[index - 1];
      const followsAbbreviatedWeekday =
        previous?.type === 'weekday' && previous.value.endsWith('.');
      return part.type === 'literal' && followsAbbreviatedWeekday
        ? part.value.replace(',', '')
        : part.value;
    })
    .join('');
}

/** The day the task is due, in the group's time zone like its list sections. */
export function formatDueDate(
  dueDate: Date,
  locale: string,
  nameLength: DueDateNameLength,
  timeZone: string,
  now: Date = new Date(),
): string {
  const distanceDays = Math.abs(dueDate.getTime() - now.getTime()) / MS_PER_DAY;
  return distanceDays <= RECENT_WINDOW_DAYS
    ? formatRecentDueDate(dueDate, locale, nameLength, timeZone)
    : dueDateFormat(locale, 'numeric', timeZone).format(dueDate);
}

const relativeDayFormats = new Map<string, Intl.RelativeTimeFormat>();

function relativeDayFormat(locale: string): Intl.RelativeTimeFormat {
  let format = relativeDayFormats.get(locale);
  if (!format) {
    format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    relativeDayFormats.set(locale, format);
  }
  return format;
}

/** A name that stands alone, where many languages write it in lower case. */
const standalone = (name: string, locale: string) =>
  name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);

/**
 * The day the task is due as one would say it: "Yesterday", "Today" and
 * "Tomorrow", the weekday for the rest of the week ahead, else its date.
 */
export function formatDueDay(
  dueDate: Date,
  locale: string,
  nameLength: DueDateNameLength,
  timeZone: string,
  now: Date = new Date(),
): string {
  const daysAhead =
    (schoolDate(dueDate, timeZone).getTime() -
      schoolDate(now, timeZone).getTime()) /
    MS_PER_DAY;
  if (Math.abs(daysAhead) <= 1) {
    return standalone(
      relativeDayFormat(locale).format(daysAhead, 'day'),
      locale,
    );
  }
  if (daysAhead > 0 && daysAhead < DAYS_PER_WEEK) {
    return standalone(
      dueDateFormat(locale, 'weekday', timeZone).format(dueDate),
      locale,
    );
  }
  return formatDueDate(dueDate, locale, nameLength, timeZone, now);
}

export function isPastDue(
  task: { dueDate: string },
  now: Date = new Date(),
): boolean {
  return new Date(task.dueDate) < now;
}

// Building a formatter is slow, and lists format every task's due date.
const schoolDayFormats = new Map<string, Intl.DateTimeFormat>();

function schoolDayFormat(timeZone: string): Intl.DateTimeFormat {
  let format = schoolDayFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    schoolDayFormats.set(timeZone, format);
  }
  return format;
}

/**
 * The school calendar day of an instant as YYYY-MM-DD, which sorts like the
 * date it names. Days follow the group's time zone, as on the server, whatever
 * zone the member's device is set to.
 */
export const schoolDayOf = (date: Date, timeZone: string) =>
  schoolDayFormat(timeZone).format(date);

/** A YYYY-MM-DD calendar day as midnight UTC, so every day is 24 hours. */
export function calendarDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/**
 * The school calendar day of an instant as midnight UTC of that date, so its
 * UTC fields read the day in the group's time zone and days are all 24 hours.
 */
export function schoolDate(instant: Date, timeZone: string): Date {
  return calendarDate(schoolDayOf(instant, timeZone));
}

/** Due today or earlier, by the school calendar day rather than the due time. */
export function isDueByEndOfToday(
  task: { dueDate: string },
  timeZone: string,
  now: Date = new Date(),
): boolean {
  return (
    schoolDayOf(new Date(task.dueDate), timeZone) <= schoolDayOf(now, timeZone)
  );
}
