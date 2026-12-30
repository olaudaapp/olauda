import type { EmailActivity } from '@/modules/admin/types';

/**
 * A calendar day (`YYYY-MM-DD`) as Unix seconds at its local midnight, where
 * the time axis puts its day ticks, so each day is labelled with its own date.
 */
export function localMidnight(day: string): number {
  // A date-time without an offset is local time; a bare date would be UTC.
  return new Date(`${day}T00:00:00`).getTime() / 1000;
}

/** The daily email counts on one time axis, as AdminTimeSeriesChart takes them. */
export function emailSeries(days: EmailActivity['days']) {
  const timestamps = days.map(({ day }) => localMidnight(day));
  const pointsOf = (count: 'sent' | 'undelivered') =>
    days.map((day, index) => ({
      timestamp: timestamps[index]!,
      value: day[count],
    }));
  return {
    start: timestamps[0] ?? 0,
    end: timestamps.at(-1) ?? 0,
    series: [
      { label: 'Sent', points: pointsOf('sent') },
      { label: 'Not delivered', points: pointsOf('undelivered') },
    ],
  };
}
