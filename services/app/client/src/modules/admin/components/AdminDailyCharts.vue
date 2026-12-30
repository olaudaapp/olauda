<script setup lang="ts">
import { computed } from 'vue';
import type { DailyActivity } from '@/modules/admin/types';
import { dailyCharts } from '@/modules/admin/utils/dailyCharts';
import { formatNumber } from '@/modules/admin/utils/format';
import AdminTimeSeriesChart from './AdminTimeSeriesChart.vue';

const props = defineProps<{
  days: readonly DailyActivity[];
  metrics: Parameters<typeof dailyCharts>[1];
}>();

const charts = computed(() => dailyCharts(props.days, props.metrics));

/** Averages of a few people a day would round away without a decimal. */
const formatCount = (value: number) => formatNumber(value, 1);
</script>

<!-- Daily figures of the last weeks, a chart each, for a grid. -->
<template>
  <AdminTimeSeriesChart
    v-for="chart in charts"
    :key="chart.title"
    v-bind="chart"
    :format="formatCount"
    daily
    whole
  />
</template>
