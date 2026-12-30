import type { MetricPoint } from '@/modules/admin/types';

type Values = readonly (number | null)[];

const measured = (values: Values) => values.filter((value) => value !== null);

/** The sum of the measured values, leaving gaps out; `null` without any. */
export function totalOf(values: Values) {
  const known = measured(values);
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null;
}

/** The mean of the measured values, leaving gaps out; `null` without any. */
export function averageOf(values: Values) {
  const total = totalOf(values);
  return total === null ? null : total / measured(values).length;
}

/**
 * The mean over the last `seconds` before `end`, which tells how things are
 * now without jumping with every sample. `null` when nothing was measured
 * lately, however much was before.
 */
export function recentAverage(
  points: readonly MetricPoint[],
  end: number,
  seconds: number,
) {
  return averageOf(
    points
      .filter(({ timestamp }) => timestamp >= end - seconds)
      .map(({ value }) => value ?? null),
  );
}

/** The highest measured value; `null` without any. */
export function peakOf(points: readonly MetricPoint[]) {
  const known = measured(points.map(({ value }) => value ?? null));
  return known.length ? Math.max(...known) : null;
}
