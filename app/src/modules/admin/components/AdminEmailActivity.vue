<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { EmailActivity } from '@/modules/admin/types';
import { emailSeries } from '@/modules/admin/utils/emailActivity';
import AdminTimeSeriesChart, {
  type ChartSeries,
} from './AdminTimeSeriesChart.vue';

const I18N_BASE = 'admin.overview.emails';

const props = defineProps<{
  activity: EmailActivity;
}>();

const { t, n } = useI18n();

const chart = computed(() => {
  const { start, end, sent, undelivered } = emailSeries(props.activity.days);
  const series: ChartSeries[] = [
    { label: t(`${I18N_BASE}.sent`), points: sent },
    { label: t(`${I18N_BASE}.undelivered`), points: undelivered },
  ];
  return { start, end, series };
});
</script>

<template>
  <AdminTimeSeriesChart
    :title="t(`${I18N_BASE}.title`)"
    :series="chart.series"
    :start="chart.start"
    :end="chart.end"
    :format="n"
    daily
    whole
    summary="total"
  />
</template>
