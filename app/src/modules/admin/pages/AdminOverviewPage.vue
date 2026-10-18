<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ArrowUp } from '@lucide/vue';
import AdminCategoryBarChart from '@/modules/admin/components/AdminCategoryBarChart.vue';
import AdminDailyBarChart from '@/modules/admin/components/AdminDailyBarChart.vue';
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
import { rankedBrowsers } from '@/modules/admin/utils/clientStats';
import { localMidnight } from '@/modules/admin/utils/emailActivity';
import type { DailyMetric } from '@/modules/admin/types';

interface DailyLineChart {
  metric: DailyMetric;
  i18nKey: string;
  summary: SeriesSummary;
}

const { stats, dailyActivity, weeklyRhythm, clientStats, loadingStats } =
  useAdminStats();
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
    const title = t(`admin.overview.chart.${chart.i18nKey}`);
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
    label: t('admin.overview.chart.sign_ins_failed'),
    color: 'bg-danger',
    values: dailyActivity.value.map((d) => d.failedSignIns),
  },
  {
    label: t('admin.overview.chart.sign_ins_succeeded'),
    values: dailyActivity.value.map((d) => d.signIns),
  },
]);

const deviceBars = computed(() =>
  (clientStats.value?.devices ?? []).map(({ device, opens }) => ({
    key: device,
    label: t(`admin.overview.chart.devices_${device}`),
    value: opens,
  })),
);

const browserBars = computed(() =>
  rankedBrowsers(clientStats.value?.browsers ?? []).map(
    ({ browser, opens }) => ({
      key: browser,
      label: t(`admin.overview.chart.browsers_${browser}`),
      value: opens,
    }),
  ),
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
          :format="formatCount"
          daily
          whole
          :summary="chart.summary"
        />
        <AdminDailyBarChart
          :title="t('admin.overview.chart.sign_ins')"
          :days="days"
          :series="signInSeries"
          summary="share"
        />
        <template v-if="clientStats">
          <AdminCategoryBarChart
            :title="t('admin.overview.chart.devices')"
            :bars="deviceBars"
          />
          <AdminCategoryBarChart
            :title="t('admin.overview.chart.browsers')"
            :bars="browserBars"
          />
        </template>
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
