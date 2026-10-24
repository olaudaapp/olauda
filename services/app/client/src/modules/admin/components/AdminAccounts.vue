<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAccountActivity } from '@/modules/admin/composables/useAccountActivity';
import { useAccountSecurity } from '@/modules/admin/composables/useAccountSecurity';
import AdminPieChart, { type PieSlice } from './AdminPieChart.vue';

interface AccountChart {
  key: string;
  slices: PieSlice[];
}

const { t } = useI18n();
const { security } = useAccountSecurity();
const { activity } = useAccountActivity();

const slice = (group: string, key: string, value: number): PieSlice => ({
  key,
  label: t(`admin.analytics.accounts.${group}.${key}`),
  value,
});

// Each chart shows as soon as its own data is there.
const charts = computed(() => {
  const result: AccountChart[] = [];

  if (security.value) {
    const { secondFactor: factor, google, apple } = security.value;
    result.push(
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
          slice('google', 'without_password', google.withoutPassword),
          slice('google', 'linked', google.linked),
          slice('google', 'not_linked', google.notLinked),
        ],
      },
      {
        key: 'apple',
        slices: [
          slice('apple', 'without_password', apple.withoutPassword),
          slice('apple', 'linked', apple.linked),
          slice('apple', 'not_linked', apple.notLinked),
        ],
      },
    );
  }

  if (activity.value) {
    const a = activity.value;
    result.push({
      key: 'activity',
      slices: [
        slice('activity', 'last_day', a.lastDay),
        slice('activity', 'last_week', a.lastWeek),
        slice('activity', 'last_four_weeks', a.lastFourWeeks),
        slice('activity', 'inactive', a.inactive),
      ],
    });
  }

  return result;
});
</script>

<template>
  <section v-if="charts.length" class="flex flex-col gap-3">
    <h3>{{ t('admin.analytics.accounts.title') }}</h3>
    <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
      <AdminPieChart
        v-for="chart in charts"
        :key="chart.key"
        :title="t(`admin.analytics.accounts.${chart.key}.title`)"
        :slices="chart.slices"
      />
    </div>
  </section>
</template>
