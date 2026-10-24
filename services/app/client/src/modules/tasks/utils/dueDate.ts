const MS_PER_DAY = 86_400_000;

/**
 * Within half a year either way, day and month alone name exactly one date,
 * so the year can go and the weekday can take its place.
 */
const RECENT_WINDOW_DAYS = 182;

export type DueDateNameLength = 'short' | 'long';

const DISTANT_FORMAT: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'numeric',
  year: 'numeric',
};

/**
 * Languages where an abbreviated weekday's period already separates it from
 * the date, making the comma Intl adds after it redundant.
 */
const COMMALESS_WEEKDAY_LANGUAGES = new Set(['de']);

function formatRecentDueDate(
  dueDate: Date,
  locale: string,
  nameLength: DueDateNameLength,
  timeZone: string,
): string {
  const parts = new Intl.DateTimeFormat(locale, {
    weekday: nameLength,
    day: 'numeric',
    month: nameLength,
    timeZone,
  }).formatToParts(dueDate);
  if (!COMMALESS_WEEKDAY_LANGUAGES.has(new Intl.Locale(locale).language)) {
    return parts.map((part) => part.value).join('');
  }
  return parts
    .map((part, index) => {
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
    : dueDate.toLocaleDateString(locale, { ...DISTANT_FORMAT, timeZone });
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
