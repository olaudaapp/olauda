import i18n from '@/i18n';

const SEC_IN_MIN = 60;
const SEC_IN_HOUR = 3600;
const SEC_IN_DAY = 86400;
const SEC_IN_WEEK = 604800;

// Formatters are costly to build and a list formats many dates.
const relativeFormats = new Map<string, Intl.RelativeTimeFormat>();

function relativeFormat(locale: string): Intl.RelativeTimeFormat {
  let format = relativeFormats.get(locale);
  if (!format) {
    format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    relativeFormats.set(locale, format);
  }
  return format;
}

/**
 * Formats a date relative to now, in the user's language:
 * - Less than a week ago: "now", "5 minutes ago", "yesterday", "3 days ago"
 * - Otherwise: the date ("5/21", "21.5."), with the year when it differs
 *
 * Spelled-out units, because the short forms abbreviate ("5 min.", "5m").
 */
export function formatDate(date: Date | string | number): string {
  const parsedDate = date instanceof Date ? date : new Date(date);
  if (isNaN(parsedDate.getTime())) return '';

  const locale = i18n.global.locale.value;
  const referenceDate = new Date();
  const diffSec = Math.floor(
    (referenceDate.getTime() - parsedDate.getTime()) / 1000,
  );

  if (diffSec >= 0 && diffSec < SEC_IN_WEEK) {
    const relative = relativeFormat(locale);
    if (diffSec < SEC_IN_MIN) return relative.format(0, 'second');
    if (diffSec < SEC_IN_HOUR) {
      return relative.format(-Math.floor(diffSec / SEC_IN_MIN), 'minute');
    }
    if (diffSec < SEC_IN_DAY) {
      return relative.format(-Math.floor(diffSec / SEC_IN_HOUR), 'hour');
    }
    return relative.format(-Math.floor(diffSec / SEC_IN_DAY), 'day');
  }

  return parsedDate.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'numeric',
    year:
      parsedDate.getFullYear() === referenceDate.getFullYear()
        ? undefined
        : 'numeric',
  });
}

/** Names a day without its year: "Monday, November 23". */
export const longDayFormat = (locale: string): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

/**
 * The month a week is in, or both of a week running into the next one,
 * shortened to stay on one line. In parts, so the year can look different.
 */
export const weekMonthParts = (
  firstDay: Date,
  lastDay: Date,
  locale: string,
): Intl.DateTimeRangeFormatPart[] =>
  new Intl.DateTimeFormat(locale, {
    month: firstDay.getMonth() === lastDay.getMonth() ? 'long' : 'short',
    year: 'numeric',
  }).formatRangeToParts(firstDay, lastDay);
