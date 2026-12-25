const MS_IN_MINUTE = 60_000;

/**
 * How long ago `date` was, in the largest unit that fits: "5 minutes ago",
 * "yesterday", "3 months ago". Under a minute it is `justNow`.
 */
export function timeAgo(
  date: Date,
  now: Date,
  locale: string,
  justNow: string,
): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / MS_IN_MINUTE);
  if (minutes < 1) return justNow;

  // Days read best as "yesterday"; the other units always count.
  const counted = new Intl.RelativeTimeFormat(locale, { numeric: 'always' });
  const hours = Math.floor(minutes / 60);
  if (hours < 1) return counted.format(-minutes, 'minute');
  if (hours < 24) return counted.format(-hours, 'hour');

  const days = Math.floor(hours / 24);
  if (days < 30) {
    return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
      -days,
      'day',
    );
  }

  const months = Math.floor(days / 30);
  if (months < 12) return counted.format(-months, 'month');
  return counted.format(-Math.floor(days / 365), 'year');
}

/**
 * How long it is until `date`: "in 6 days", "in 5 hours". Days are rounded, so
 * something that lasts a week starts out at 7 days.
 */
export function timeUntil(date: Date, now: Date, locale: string): string {
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'always' });
  const minutes = Math.ceil((date.getTime() - now.getTime()) / MS_IN_MINUTE);
  if (minutes < 60) return format.format(Math.max(minutes, 1), 'minute');

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return format.format(hours, 'hour');
  return format.format(Math.round(minutes / (24 * 60)), 'day');
}
