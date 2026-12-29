<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import AdminFigure from '@/modules/admin/components/AdminFigure.vue';
import AdminSecurityAccounts from '@/modules/admin/components/AdminSecurityAccounts.vue';
import AdminSecurityNetworks from '@/modules/admin/components/AdminSecurityNetworks.vue';
import {
  ANOMALY_RANGES,
  isAnomalyRange,
  useSecurityAnomalies,
} from '@/modules/admin/composables/useSecurityAnomalies';

const { t, n } = useI18n();
const router = useRouter();
const { range, anomalies, loading, failed, setRange, load } =
  useSecurityAnomalies();

const rangeItems = computed(() =>
  ANOMALY_RANGES.map((id) => ({ id, label: t(`admin.server.ranges.${id}`) })),
);

function onRangeChange(id: string) {
  if (isAnomalyRange(id)) void setRange(id);
}

const totals = computed(() => {
  const a = anomalies.value;
  if (!a) return [];
  return [
    { key: 'failed_sign_ins', value: a.failedSignIns },
    { key: 'failed_second_factors', value: a.failedSecondFactors },
    { key: 'lockouts', value: a.lockouts },
    { key: 'stolen_sessions', value: a.stolenSessions },
  ];
});

function blockNetwork(network: string) {
  void router.push({ name: 'admin-network-blocks', query: { network } });
}
</script>

<template>
  <BasePageHeader>{{ t('admin.security.title') }}</BasePageHeader>
  <div class="flex flex-col gap-6">
    <BaseTabs
      :items="rangeItems"
      :active-id="range"
      :label="t('admin.server.range')"
      @change="onRangeChange"
    />

    <BaseLoading v-if="loading" />
    <BaseLoadError v-else-if="failed" @retry="load">
      {{ t('admin.security.errors.load') }}
    </BaseLoadError>
    <template v-else-if="anomalies">
      <dl class="grid grid-cols-2 gap-4 md:grid-cols-4">
        <AdminFigure
          v-for="total in totals"
          :key="total.key"
          :label="t(`admin.security.totals.${total.key}`)"
          :value="n(total.value)"
          :danger="total.key === 'stolen_sessions' && total.value > 0"
        />
      </dl>

      <BaseSection
        :title="t('admin.security.networks.title')"
        :description="t('admin.security.networks.description')"
      >
        <AdminSecurityNetworks
          :networks="anomalies.networks"
          @block="blockNetwork"
        />
      </BaseSection>

      <BaseSection
        :title="t('admin.security.accounts.title')"
        :description="t('admin.security.accounts.description')"
      >
        <AdminSecurityAccounts :accounts="anomalies.accounts" />
      </BaseSection>
    </template>
  </div>
</template>
