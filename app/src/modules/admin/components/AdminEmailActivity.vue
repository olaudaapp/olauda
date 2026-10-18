<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { EmailActivity } from '@/modules/admin/types';
import AdminDailyBarChart from './AdminDailyBarChart.vue';
import AdminPieChart, { type PieSlice } from './AdminPieChart.vue';

const I18N_BASE = 'admin.overview.emails';

const props = defineProps<{
  activity: EmailActivity;
}>();

const { t } = useI18n();

const sentPerDay = computed(() =>
  props.activity.days.map(({ day, sent }) => ({ day, value: sent })),
);

// From the outcome that went right to the one that went most wrong.
const outcomes = computed<PieSlice[]>(() => {
  const { delivered, bounced, failed } = props.activity;
  const slices = [
    { key: 'delivered', value: delivered },
    { key: 'bounced', value: bounced },
    { key: 'failed', value: failed },
  ];
  return slices.map((slice) => ({
    ...slice,
    label: t(`${I18N_BASE}.outcomes.${slice.key}`),
  }));
});
</script>

<!-- Two cards side by side in the daily charts' grid. -->
<template>
  <AdminDailyBarChart :title="t(`${I18N_BASE}.sent`)" :points="sentPerDay" />
  <AdminPieChart :title="t(`${I18N_BASE}.outcomes.title`)" :slices="outcomes" />
</template>
