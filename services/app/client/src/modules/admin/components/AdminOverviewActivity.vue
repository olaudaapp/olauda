<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { ChevronRight } from '@lucide/vue';
import { dailyActivityQuery } from '@/modules/admin/utils/adminQueries';
import { localMidnight } from '@/modules/admin/utils/emailActivity';
import type { DailyMetric } from '@/modules/admin/types';
import AdminChartCard from './AdminChartCard.vue';
import AdminChartGrid from './AdminChartGrid.vue';
import AdminTimeSeriesChart, {
  type SeriesSummary,
} from './AdminTimeSeriesChart.vue';

const CHARTS: readonly {
  metric: DailyMetric;
  i18nKey: string;
  summary: SeriesSummary;
}[] = [
  { metric: 'activeUsers', i18nKey: 'active_users', summary: 'average' },
  { metric: 'appOpens', i18nKey: 'app_opens', summary: 'total' },
];

const { t, n } = useI18n();
const query = useQuery(dailyActivityQuery());

const days = computed(() => query.data.value ?? []);
const timestamps = computed(() => days.value.map((d) => localMidnight(d.day)));

const formatCount = (value: number) => n(value, { maximumFractionDigits: 1 });

const charts = computed(() =>
  CHARTS.map((chart) => {
    const title = t(`admin.charts.${chart.i18nKey}`);
    return {
      key: chart.i18nKey,
      title,
      summary: chart.summary,
      series: [
        {
          label: title,
          points: days.value.map((d, i) => ({
            timestamp: timestamps.value[i]!,
            value: d[chart.metric],
          })),
        },
      ],
    };
  }),
);
</script>

<template>
  <section
    v-if="query.isPending.value || days.length"
    class="flex flex-col gap-3"
  >
    <header class="flex items-baseline justify-between gap-2">
      <h3>{{ t('admin.charts.last_28_days') }}</h3>
      <RouterLink
        :to="{ name: 'admin-analytics' }"
        class="flex items-center gap-0.5 text-sm font-semibold text-on-ghost-muted transition-hover hover:text-on-ghost"
      >
        {{ t('admin.analytics.title') }}
        <ChevronRight :size="16" aria-hidden="true" />
      </RouterLink>
    </header>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <template v-for="chart in charts" :key="chart.key">
        <!-- An empty chart of the same build holds the height until the days
             arrive. -->
        <AdminChartCard
          v-if="query.isPending.value"
          :title="chart.title"
          summary="–"
          aria-busy="true"
        >
          <AdminChartGrid :ticks="[]" :top="1" :format="formatCount">
            <template #axis><div class="h-4"></div></template>
          </AdminChartGrid>
        </AdminChartCard>
        <AdminTimeSeriesChart
          v-else
          :title="chart.title"
          :series="chart.series"
          :start="timestamps[0] ?? 0"
          :end="timestamps.at(-1) ?? 0"
          :format="formatCount"
          daily
          whole
          :summary="chart.summary"
        />
      </template>
    </div>
  </section>
</template>
