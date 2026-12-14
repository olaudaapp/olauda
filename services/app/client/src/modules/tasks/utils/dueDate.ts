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

// Search formats both the current list and the archive in one pass.
const dueDateFormats = new Map<string, Intl.DateTimeFormat>();

function dueDateFormat(
  locale: string,
  length: DueDateNameLength | 'numeric',
  timeZone: string,
) {
  const key = `${locale}:${length}:${timeZone}`;
  let format = dueDateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(
      locale,
      length === 'numeric'
        ? { ...DISTANT_FORMAT, timeZone }
        : { weekday: length, day: 'numeric', month: length, timeZone },
    );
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
