import type { EmailActivity, MetricPoint } from '@/modules/admin/types';

export interface EmailSeries {
  /** The first and last day, in Unix seconds. */
  start: number;
  end: number;
  sent: MetricPoint[];
  undelivered: MetricPoint[];
}

/**
 * A calendar day (`YYYY-MM-DD`) as Unix seconds at its local midnight, where
 * the time axis puts its day ticks, so each day is labelled with its own date.
 */
export function localMidnight(day: string): number {
  // A date-time without an offset is local time; a bare date would be UTC.
  return new Date(`${day}T00:00:00`).getTime() / 1000;
}

/** The daily email counts as time series on one shared axis. */
export function emailSeries(days: EmailActivity['days']): EmailSeries {
  const timestamps = days.map(({ day }) => localMidnight(day));
  return {
    start: timestamps[0] ?? 0,
    end: timestamps.at(-1) ?? 0,
    sent: days.map(({ sent }, i) => ({
      timestamp: timestamps[i]!,
      value: sent,
    })),
    undelivered: days.map(({ undelivered }, i) => ({
      timestamp: timestamps[i]!,
      value: undelivered,
    })),
  };
}
