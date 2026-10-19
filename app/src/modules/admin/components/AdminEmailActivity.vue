<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { EmailActivity } from '@/modules/admin/types';
import { emailSeries } from '@/modules/admin/utils/emailActivity';
import AdminTimeSeriesChart, {
  type ChartSeries,
} from './AdminTimeSeriesChart.vue';

const props = defineProps<{
  activity: EmailActivity;
}>();

const { t, n } = useI18n();

const chart = computed(() => {
  const { start, end, sent, undelivered } = emailSeries(props.activity.days);
  const series: ChartSeries[] = [
    { label: t('admin.email.sent'), points: sent },
    { label: t('admin.email.undelivered'), points: undelivered },
  ];
  return { start, end, series };
});
</script>

<template>
  <AdminTimeSeriesChart
    :title="t('admin.email.per_day')"
    :series="chart.series"
    :start="chart.start"
    :end="chart.end"
    :format="n"
    daily
    whole
    summary="total"
  />
</template>
