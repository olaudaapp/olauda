<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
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

    <div v-if="loading" class="flex justify-center p-4">
      <BaseSpinner on="ghost" size="20px" />
    </div>
    <div v-else-if="failed" class="flex justify-center p-4">
      <BaseButton variant="ghost" @click="load">
        {{ t('common.actions.retry') }}
      </BaseButton>
    </div>
    <template v-else-if="anomalies">
      <dl class="grid grid-cols-2 gap-4 m-0 md:grid-cols-4">
        <div
          v-for="total in totals"
          :key="total.key"
          class="flex flex-col gap-1 rounded-xl border border-ghost-border bg-surface px-4 py-3"
        >
          <dt class="text-sm text-on-ghost-muted">
            {{ t(`admin.security.totals.${total.key}`) }}
          </dt>
          <dd
            class="m-0 text-2xl font-bold tabular-nums"
            :class="{
              'text-danger': total.key === 'stolen_sessions' && total.value > 0,
            }"
          >
            {{ n(total.value) }}
          </dd>
        </div>
      </dl>

      <section class="flex flex-col gap-2">
        <h2 class="m-0 text-base font-semibold">
          {{ t('admin.security.networks.title') }}
        </h2>
        <p class="m-0 text-sm text-on-ghost-muted">
          {{ t('admin.security.networks.description') }}
        </p>
        <AdminSecurityNetworks
          :networks="anomalies.networks"
          @block="blockNetwork"
        />
      </section>

      <section class="flex flex-col gap-2">
        <h2 class="m-0 text-base font-semibold">
          {{ t('admin.security.accounts.title') }}
        </h2>
        <p class="m-0 text-sm text-on-ghost-muted">
          {{ t('admin.security.accounts.description') }}
        </p>
        <AdminSecurityAccounts :accounts="anomalies.accounts" />
      </section>
    </template>
  </div>
</template>
