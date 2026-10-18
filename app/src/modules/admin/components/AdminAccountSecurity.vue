<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAccountSecurity } from '@/modules/admin/composables/useAccountSecurity';
import AdminPieChart, { type PieSlice } from './AdminPieChart.vue';

const I18N_BASE = 'admin.overview.accounts';

const { t } = useI18n();
const { security } = useAccountSecurity();

const charts = computed(() => {
  const s = security.value;
  if (!s) return [];

  const { secondFactor: factor, google } = s;
  const slice = (group: string, key: string, value: number): PieSlice => ({
    key,
    label: t(`${I18N_BASE}.${group}.${key}`),
    value,
  });

  // From the strongest protection to none, and from the most reliance on
  // Google to none: the blues fade along that order.
  return [
    {
      key: 'second_factor',
      slices: [
        slice('second_factor', 'both', factor.both),
        slice('second_factor', 'passkey_only', factor.passkeyOnly),
        slice('second_factor', 'mfa_only', factor.mfaOnly),
        slice('second_factor', 'neither', factor.neither),
      ],
    },
    {
      key: 'google',
      slices: [
        slice('google', 'google_only', google.googleOnly),
        slice('google', 'linked', google.linked),
        slice('google', 'not_linked', google.notLinked),
      ],
    },
  ];
});
</script>

<template>
  <section v-if="charts.length" class="flex flex-col gap-3">
    <h3>{{ t(`${I18N_BASE}.title`) }}</h3>
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <AdminPieChart
        v-for="chart in charts"
        :key="chart.key"
        :title="t(`${I18N_BASE}.${chart.key}.title`)"
        :slices="chart.slices"
      />
    </div>
  </section>
</template>
