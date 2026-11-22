<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AdminCategoryBarChart from '@/modules/admin/components/AdminCategoryBarChart.vue';
import AdminDailyBarChart from '@/modules/admin/components/AdminDailyBarChart.vue';
import AdminWeeklyRhythmHeatmap from '@/modules/admin/components/AdminWeeklyRhythmHeatmap.vue';
import AdminAccounts from '@/modules/admin/components/AdminAccounts.vue';
import AdminTimeSeriesChart, {
  type SeriesSummary,
} from '@/modules/admin/components/AdminTimeSeriesChart.vue';
import { useAdminStats } from '@/modules/admin/composables/useAdminStats';
import { rankedBrowsers } from '@/modules/admin/utils/clientStats';
import { localMidnight } from '@/modules/admin/utils/emailActivity';
import type { DailyMetric } from '@/modules/admin/types';

interface DailyLineChart {
  metric: DailyMetric;
  i18nKey: string;
  summary: SeriesSummary;
}

const {
  dailyActivity,
  weeklyRhythm,
  clientStats,
  loadingStats,
  statsFailed,
  reloadStats,
} = useAdminStats();
const { t, n } = useI18n();

// Paired for the two-column grid: usage, growth, then content and security.
// Sign-ins stay bars, because their stacked outcomes only add up as bars.
const dailyLineCharts: readonly DailyLineChart[] = [
  { metric: 'appOpens', i18nKey: 'app_opens', summary: 'total' },
  { metric: 'activeUsers', i18nKey: 'active_users', summary: 'average' },
  { metric: 'newUsers', i18nKey: 'new_users', summary: 'total' },
  { metric: 'newGroups', i18nKey: 'new_groups', summary: 'total' },
  { metric: 'newItems', i18nKey: 'new_tasks', summary: 'total' },
];

const days = computed(() => dailyActivity.value.map((d) => d.day));
const timestamps = computed(() => days.value.map(localMidnight));

const formatCount = (value: number) => n(value, { maximumFractionDigits: 1 });

const lineCharts = computed(() =>
  dailyLineCharts.map((chart) => {
    const title = t(`admin.charts.${chart.i18nKey}`);
    return {
      key: chart.i18nKey,
      title,
      summary: chart.summary,
      series: [
        {
          label: title,
          points: dailyActivity.value.map((d, i) => ({
            timestamp: timestamps.value[i]!,
            value: d[chart.metric],
          })),
        },
      ],
    };
  }),
);

const signInSeries = computed(() => [
  {
    label: t('admin.charts.sign_ins_failed'),
    color: 'bg-danger',
    values: dailyActivity.value.map((d) => d.failedSignIns),
  },
  {
    label: t('admin.charts.sign_ins_succeeded'),
    values: dailyActivity.value.map((d) => d.signIns),
  },
]);

const deviceBars = computed(() =>
  (clientStats.value?.devices ?? []).map(({ device, opens }) => ({
    key: device,
    label: t(`admin.charts.devices_${device}`),
    value: opens,
  })),
);

const browserBars = computed(() =>
  rankedBrowsers(clientStats.value?.browsers ?? []).map(
    ({ browser, opens }) => ({
      key: browser,
      label: t(`admin.charts.browsers_${browser}`),
      value: opens,
    }),
  ),
);

const platformBars = computed(() =>
  (clientStats.value?.platforms ?? []).map(({ platform, opens }) => ({
    key: platform,
    label: t(`admin.charts.platforms_${platform}`),
    value: opens,
  })),
);
</script>

<template>
  <BasePageHeader>{{ t('admin.analytics.title') }}</BasePageHeader>

  <div v-if="loadingStats" class="flex justify-center p-10">
    <BaseSpinner on="ghost" size="24px" />
  </div>
  <div v-else-if="statsFailed" class="flex justify-center p-10">
    <BaseButton variant="ghost" @click="reloadStats()">{{
      t('common.actions.retry')
    }}</BaseButton>
  </div>
  <div v-else class="flex flex-col gap-7">
    <section class="flex flex-col gap-3">
      <h3>{{ t('admin.charts.last_28_days') }}</h3>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AdminTimeSeriesChart
          v-for="chart in lineCharts"
          :key="chart.key"
          :title="chart.title"
          :series="chart.series"
          :start="timestamps[0] ?? 0"
          :end="timestamps.at(-1) ?? 0"
          :format="formatCount"
          daily
          whole
          :summary="chart.summary"
        />
        <AdminDailyBarChart
          :title="t('admin.charts.sign_ins')"
          :days="days"
          :series="signInSeries"
          summary="share"
        />
        <template v-if="clientStats">
          <AdminCategoryBarChart
            :title="t('admin.charts.devices')"
            :bars="deviceBars"
          />
          <AdminCategoryBarChart
            :title="t('admin.charts.browsers')"
            :bars="browserBars"
          />
          <AdminCategoryBarChart
            :title="t('admin.charts.platforms')"
            :bars="platformBars"
          />
        </template>
      </div>
    </section>

    <section v-if="weeklyRhythm" class="flex flex-col gap-3">
      <div>
        <h3>{{ t('admin.analytics.weekly_rhythm.title') }}</h3>
        <p class="text-sm text-on-ghost-muted">
          {{
            t('admin.analytics.weekly_rhythm.hint', {
              weeks: weeklyRhythm.weeks,
            })
          }}
        </p>
      </div>
      <AdminWeeklyRhythmHeatmap
        :title="t('admin.analytics.weekly_rhythm.chart')"
        :rhythm="weeklyRhythm"
      />
    </section>

    <AdminAccounts />
  </div>
</template>
