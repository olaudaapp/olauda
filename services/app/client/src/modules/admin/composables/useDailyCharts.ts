import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { DailyActivity, DailyMetric } from '@/modules/admin/types';
import { localMidnight } from '@/modules/admin/utils/emailActivity';

/** The charts of the daily figures: what they are called and add up as. */
const CHARTS = {
  appOpens: { i18nKey: 'app_opens', summary: 'total' },
  activeUsers: { i18nKey: 'active_users', summary: 'average' },
  newUsers: { i18nKey: 'new_users', summary: 'total' },
  newGroups: { i18nKey: 'new_groups', summary: 'total' },
  newItems: { i18nKey: 'new_tasks', summary: 'total' },
} as const satisfies Partial<Record<DailyMetric, object>>;

/** A line chart per metric over the same days, with what each one shows. */
export function useDailyCharts(
  metrics: readonly (keyof typeof CHARTS)[],
  days: () => readonly DailyActivity[],
) {
  const { t, n } = useI18n();

  const timestamps = computed(() =>
    days().map(({ day }) => localMidnight(day)),
  );

  const charts = computed(() =>
    metrics.map((metric) => {
      const { i18nKey, summary } = CHARTS[metric];
      const title = t(`admin.charts.${i18nKey}`);
      const points = days().map((day, index) => ({
        timestamp: timestamps.value[index]!,
        value: day[metric],
      }));
      return {
        key: metric,
        title,
        summary,
        series: [{ label: title, points }],
      };
    }),
  );

  return {
    charts,
    start: computed(() => timestamps.value[0] ?? 0),
    end: computed(() => timestamps.value.at(-1) ?? 0),
    formatCount: (value: number) => n(value, { maximumFractionDigits: 1 }),
  };
}
