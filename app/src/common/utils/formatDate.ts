import i18n from '@/i18n';

const SEC_IN_MIN = 60;
const SEC_IN_HOUR = 3600;
const SEC_IN_DAY = 86400;
const SEC_IN_WEEK = 604800;

/**
 * Formats a date relative to a reference date, in the user's language:
 * - Less than a week ago: "now", "5 minutes ago", "yesterday", "3 days ago"
 * - Otherwise: the date ("5/21", "21.5."), with the year when it differs
 *
 * Spelled-out units, because the short forms abbreviate ("5 min.", "5m").
 */
export function formatDate(
  date: Date | string | number,
  referenceDate: Date = new Date(),
): string {
  const parsedDate =
    typeof date === 'string' || typeof date === 'number'
      ? new Date(date)
      : date;

  // Handle invalid dates gracefully
  if (!parsedDate || isNaN(parsedDate.getTime())) {
    return '';
  }

  const locale = i18n.global.locale.value;
  const diffSec = Math.floor(
    (referenceDate.getTime() - parsedDate.getTime()) / 1000,
  );

  if (diffSec >= 0 && diffSec < SEC_IN_WEEK) {
    const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (diffSec < SEC_IN_MIN) return relative.format(0, 'second');
    if (diffSec < SEC_IN_HOUR) {
      return relative.format(-Math.floor(diffSec / SEC_IN_MIN), 'minute');
    }
    if (diffSec < SEC_IN_DAY) {
      return relative.format(-Math.floor(diffSec / SEC_IN_HOUR), 'hour');
    }
    return relative.format(-Math.floor(diffSec / SEC_IN_DAY), 'day');
  }

  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'numeric',
    year:
      parsedDate.getFullYear() === referenceDate.getFullYear()
        ? undefined
        : 'numeric',
  }).format(parsedDate);
}
