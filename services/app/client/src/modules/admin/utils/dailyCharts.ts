import type { DailyActivity, DailyMetric } from '@/modules/admin/types';
import { localMidnight } from './emailActivity';

/** What the charts of the daily figures are called and add up as. */
const CHARTS = {
  activeUsers: { title: 'Active Users', summary: 'average' },
  appOpens: { title: 'App Opens', summary: 'total' },
  newUsers: { title: 'New Users', summary: 'total' },
  newGroups: { title: 'New Groups', summary: 'total' },
  newItems: { title: 'New Tasks', summary: 'total' },
} as const satisfies Partial<Record<DailyMetric, object>>;

/** A line chart per metric over the same days, as AdminTimeSeriesChart takes it. */
export function dailyCharts(
  days: readonly DailyActivity[],
  metrics: readonly (keyof typeof CHARTS)[],
) {
  const timestamps = days.map(({ day }) => localMidnight(day));
  return metrics.map((metric) => {
    const { title, summary } = CHARTS[metric];
    return {
      title,
      summary,
      start: timestamps[0] ?? 0,
      end: timestamps.at(-1) ?? 0,
      series: [
        {
          label: title,
          points: days.map((day, index) => ({
            timestamp: timestamps[index]!,
            value: day[metric],
          })),
        },
      ],
    };
  });
}
