<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowUp } from '@lucide/vue';
import AdminDailyBarChart, {
  type DailySummary,
} from '@/modules/admin/components/AdminDailyBarChart.vue';
import AdminAccessControls from '@/modules/admin/components/AdminAccessControls.vue';
import AdminCleanupJobs from '@/modules/admin/components/AdminCleanupJobs.vue';
import AdminServerMetrics from '@/modules/admin/components/AdminServerMetrics.vue';
import AdminWeeklyRhythmHeatmap from '@/modules/admin/components/AdminWeeklyRhythmHeatmap.vue';
import AdminAccounts from '@/modules/admin/components/AdminAccounts.vue';
import AdminEmailActivity from '@/modules/admin/components/AdminEmailActivity.vue';
import AdminEmailQuota from '@/modules/admin/components/AdminEmailQuota.vue';
import AdminTimeSeriesChart, {
  type SeriesSummary,
} from '@/modules/admin/components/AdminTimeSeriesChart.vue';
import { useAdminStats } from '@/modules/admin/composables/useAdminStats';
import { useEmailStats } from '@/modules/admin/composables/useEmailStats';
import { localMidnight } from '@/modules/admin/utils/emailActivity';
import type { DailyMetric } from '@/modules/admin/types';

interface DailyLineChart {
  metric: DailyMetric;
  i18nKey: string;
  summary: SeriesSummary;
}

interface DailyChart {
  i18nKey: string;
  /** Stacked bottom up; a single series is named by the chart's title. */
  series: readonly { metric: DailyMetric; i18nKey?: string; color?: string }[];
  summary?: DailySummary;
}

const { stats, dailyActivity, weeklyRhythm, loadingStats } = useAdminStats();
const { activity: emailActivity, quota: emailQuota } = useEmailStats();
const { t, n } = useI18n();

const headlineStats = computed(() =>
  stats.value
    ? [
        {
          key: 'users',
          value: stats.value.userCount,
          increase: stats.value.newUsersThisWeek,
        },
        {
          key: 'tasks',
          value: stats.value.itemCount,
          increase: stats.value.newItemsThisWeek,
        },
      ]
    : [],
);

// Usage goes on from day to day, so it reads as a line; growth, content and
// security are separate events, counted as bars. Both pair up in the grid.
const dailyLineCharts: readonly DailyLineChart[] = [
  { metric: 'appOpens', i18nKey: 'app_opens', summary: 'total' },
  { metric: 'activeUsers', i18nKey: 'active_users', summary: 'average' },
];

const dailyCharts: readonly DailyChart[] = [
  { i18nKey: 'new_users', series: [{ metric: 'newUsers' }] },
  { i18nKey: 'new_groups', series: [{ metric: 'newGroups' }] },
  { i18nKey: 'new_tasks', series: [{ metric: 'newItems' }] },
  {
    i18nKey: 'sign_ins',
    series: [
      {
        metric: 'failedSignIns',
        i18nKey: 'sign_ins_failed',
        color: 'bg-danger',
      },
      { metric: 'signIns', i18nKey: 'sign_ins_succeeded' },
    ],
    summary: 'share',
  },
];

const days = computed(() => dailyActivity.value.map((d) => d.day));
const timestamps = computed(() => days.value.map(localMidnight));

const formatUsage = (value: number) => n(value, { maximumFractionDigits: 1 });

const lineCharts = computed(() =>
  dailyLineCharts.map((chart) => ({
    key: chart.i18nKey,
    title: t(`admin.overview.chart.${chart.i18nKey}`),
    summary: chart.summary,
    series: [
      {
        label: t(`admin.overview.chart.${chart.i18nKey}_series`),
        points: dailyActivity.value.map((d, i) => ({
          timestamp: timestamps.value[i]!,
          value: d[chart.metric],
        })),
      },
    ],
  })),
);

const charts = computed(() =>
  dailyCharts.map((chart) => {
    const title = t(`admin.overview.chart.${chart.i18nKey}`);
    return {
      key: chart.i18nKey,
      title,
      summary: chart.summary,
      series: chart.series.map((s) => ({
        label: s.i18nKey ? t(`admin.overview.chart.${s.i18nKey}`) : title,
        color: s.color,
        values: dailyActivity.value.map((d) => d[s.metric]),
      })),
    };
  }),
);
</script>

<template>
  <BasePageHeader>{{ t('admin.overview.title') }}</BasePageHeader>

  <div v-if="loadingStats && !stats" class="flex justify-center p-10">
    <BaseSpinner on="ghost" size="24px" />
  </div>
  <div v-else-if="stats" class="flex flex-col gap-7">
    <div class="grid md:grid-cols-2 xl:grid-cols-3 px-4 gap-8">
      <div v-for="s in headlineStats" :key="s.key">
        <div class="text-base font-medium text-on-ghost-muted">
          {{ t(`admin.overview.stats.${s.key}`) }}
        </div>
        <div class="flex items-start gap-2 mt-1">
          <div class="text-3xl font-bold leading-none tabular-nums">
            {{ s.value }}
          </div>
          <div class="flex items-center text-base/5">
            <ArrowUp
              :class="s.increase > 0 ? 'text-success' : 'text-on-ghost-muted'"
              :size="20"
            />
            <span class="font-bold ml-0.5">{{ s.increase }}</span>
            <span class="text-on-ghost-muted ml-1">{{
              t('admin.overview.stats.last_week')
            }}</span>
          </div>
        </div>

        <div v-if="s.key === 'users'" class="flex mt-4">
          <div class="flex flex-1 flex-col">
            <span class="text-on-ghost-muted text-sm leading-none">{{
              t('admin.overview.stats.pending_sign_ups')
            }}</span>

            <span class="font-bold tabular-nums">{{
              stats.pendingSignUps
            }}</span>
          </div>
          <div class="border-r border-ghost-border mx-4"></div>
          <div class="flex flex-1 flex-col">
            <span class="text-on-ghost-muted text-sm leading-none">{{
              t('admin.overview.stats.banned')
            }}</span>
            <span class="font-bold tabular-nums">{{ stats.bannedCount }}</span>
          </div>
          <div class="border-r border-ghost-border mx-4"></div>
          <div class="flex flex-1 flex-col">
            <span class="text-on-ghost-muted text-sm leading-none">{{
              t('admin.overview.stats.active_week')
            }}</span>
            <span class="font-bold tabular-nums">{{
              stats.activeUsersThisWeek
            }}</span>
          </div>
        </div>
      </div>
      <AdminEmailQuota v-if="emailQuota" :quota="emailQuota" />
    </div>

    <AdminAccounts />

    <section class="flex flex-col gap-3">
      <h3>{{ t('admin.overview.chart.title') }}</h3>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <AdminTimeSeriesChart
          v-for="chart in lineCharts"
          :key="chart.key"
          :title="chart.title"
          :series="chart.series"
          :start="timestamps[0] ?? 0"
          :end="timestamps.at(-1) ?? 0"
          :format="formatUsage"
          daily
          :summary="chart.summary"
        />
        <AdminDailyBarChart
          v-for="chart in charts"
          :key="chart.key"
          :title="chart.title"
          :days="days"
          :series="chart.series"
          :summary="chart.summary"
        />
        <AdminEmailActivity
          v-if="emailActivity"
          class="md:col-span-2"
          :activity="emailActivity"
        />
      </div>
    </section>

    <section v-if="weeklyRhythm" class="flex flex-col gap-3">
      <div>
        <h3>{{ t('admin.overview.weekly_rhythm.title') }}</h3>
        <p class="text-sm text-on-ghost-muted">
          {{
            t('admin.overview.weekly_rhythm.hint', {
              weeks: weeklyRhythm.weeks,
            })
          }}
        </p>
      </div>
      <AdminWeeklyRhythmHeatmap
        :title="t('admin.overview.weekly_rhythm.chart')"
        :rhythm="weeklyRhythm"
      />
    </section>

    <AdminCleanupJobs />

    <AdminServerMetrics />
  </div>

  <!-- Outside the stats: the switches must work even when they fail to load. -->
  <AdminAccessControls class="mt-7" />
</template>
