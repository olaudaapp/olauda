<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import AdminCategoryBarChart from '@/modules/admin/components/AdminCategoryBarChart.vue';
import AdminDailyBarChart from '@/modules/admin/components/AdminDailyBarChart.vue';
import AdminWeeklyRhythmHeatmap from '@/modules/admin/components/AdminWeeklyRhythmHeatmap.vue';
import AdminAccounts from '@/modules/admin/components/AdminAccounts.vue';
import AdminTimeSeriesChart from '@/modules/admin/components/AdminTimeSeriesChart.vue';
import { useAdminStats } from '@/modules/admin/composables/useAdminStats';
import { useDailyCharts } from '@/modules/admin/composables/useDailyCharts';
import { rankedBrowsers } from '@/modules/admin/utils/clientStats';

const {
  dailyActivity,
  weeklyRhythm,
  clientStats,
  loadingStats,
  statsFailed,
  reloadStats,
} = useAdminStats();
const { t } = useI18n();

// Paired for the two-column grid: usage, growth, then content and security.
// Sign-ins stay bars, because their stacked outcomes only add up as bars.
const { charts, start, end, formatCount } = useDailyCharts(
  ['appOpens', 'activeUsers', 'newUsers', 'newGroups', 'newItems'],
  () => dailyActivity.value,
);
const days = computed(() => dailyActivity.value.map(({ day }) => day));

const signInSeries = computed(() => [
  {
    label: t('admin.charts.sign_ins_failed'),
    color: 'bg-chart-danger',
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

  <BaseLoading v-if="loadingStats" />
  <BaseLoadError v-else-if="statsFailed" @retry="reloadStats()">
    {{ t('admin.errors.load_stats') }}
  </BaseLoadError>
  <div v-else class="flex flex-col gap-7">
    <BaseSection :title="t('admin.charts.last_28_days')">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AdminTimeSeriesChart
          v-for="chart in charts"
          :key="chart.key"
          :title="chart.title"
          :series="chart.series"
          :start="start"
          :end="end"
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
    </BaseSection>

    <BaseSection
      v-if="weeklyRhythm"
      :title="t('admin.analytics.weekly_rhythm.title')"
      :description="
        t('admin.analytics.weekly_rhythm.hint', { weeks: weeklyRhythm.weeks })
      "
    >
      <AdminWeeklyRhythmHeatmap
        :title="t('admin.analytics.weekly_rhythm.chart')"
        :rhythm="weeklyRhythm"
      />
    </BaseSection>

    <AdminAccounts />
  </div>
</template>
