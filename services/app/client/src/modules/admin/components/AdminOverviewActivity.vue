<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { ChevronRight } from '@lucide/vue';
import { useDailyCharts } from '@/modules/admin/composables/useDailyCharts';
import { dailyActivityQuery } from '@/modules/admin/utils/adminQueries';
import AdminChartCard from './AdminChartCard.vue';
import AdminChartGrid from './AdminChartGrid.vue';
import AdminTimeSeriesChart from './AdminTimeSeriesChart.vue';

const { t } = useI18n();
const query = useQuery(dailyActivityQuery());
const days = computed(() => query.data.value ?? []);
const { charts, start, end, formatCount } = useDailyCharts(
  ['activeUsers', 'appOpens'],
  () => days.value,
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
        class="flex items-center gap-0.5 text-sm font-semibold hover-brighten"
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
          :start="start"
          :end="end"
          :format="formatCount"
          daily
          whole
          :summary="chart.summary"
        />
      </template>
    </div>
  </section>
</template>
