<script setup lang="ts">
import { computed, ref } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import { addDays, isoDate } from '@/common/utils/isoDate';
import AdminFigure from '@/modules/admin/components/AdminFigure.vue';
import AdminFigures from '@/modules/admin/components/AdminFigures.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminNetworkBlockModal from '@/modules/admin/components/AdminNetworkBlockModal.vue';
import AdminPageControls from '@/modules/admin/components/AdminPageControls.vue';
import AdminRangeTabs from '@/modules/admin/components/AdminRangeTabs.vue';
import AdminSecurityAccounts from '@/modules/admin/components/AdminSecurityAccounts.vue';
import AdminSecurityBlocks from '@/modules/admin/components/AdminSecurityBlocks.vue';
import AdminSecurityNetworks from '@/modules/admin/components/AdminSecurityNetworks.vue';
import { useNetworkBlocks } from '@/modules/admin/composables/useNetworkBlocks';
import { useRouteQueryState } from '@/modules/admin/composables/useRouteQueryState';
import type { AnomalyRange, SecurityAnomalies } from '@/modules/admin/types';
import { securityAnomaliesQuery } from '@/modules/admin/utils/adminQueries';
import { formatNetwork, formatNumber } from '@/modules/admin/utils/format';

const RANGES: readonly AnomalyRange[] = ['24h', '7d'];
const RANGE_DAYS: Record<AnomalyRange, number> = { '24h': 1, '7d': 7 };

const { params, setParams } = useRouteQueryState<{ range: AnomalyRange }>({
  defaults: { range: '24h' },
  rules: { range: RANGES },
});
const range = computed({
  get: () => params.value.range,
  set: (next) => void setParams({ range: next }),
});

// Another range keeps the figures on screen until it arrived.
const anomalies = useQuery(
  computed(() => ({
    ...securityAnomaliesQuery(range.value),
    placeholderData: keepPreviousData,
  })),
);

function figuresOf(data: SecurityAnomalies) {
  // The log counts in whole days, so its list may start a little earlier.
  const from = isoDate(addDays(new Date(), -RANGE_DAYS[range.value]));
  const log = (query: Record<string, string>) => ({
    name: 'admin-log',
    query: { ...query, outcome: 'failure', from },
  });
  return [
    {
      label: 'Failed Sign-Ins',
      value: formatNumber(data.failedSignIns),
      to: log({ type: 'auth:sign_in' }),
    },
    {
      label: 'Failed Second Factors',
      value: formatNumber(data.failedSecondFactors),
      to: log({ type: 'auth:second_factor' }),
    },
    {
      label: 'Lockouts',
      value: formatNumber(data.lockouts),
      to: log({ search: '_locked' }),
    },
    {
      label: 'Stolen Sessions',
      value: formatNumber(data.stolenSessions),
      danger: data.stolenSessions > 0,
      to: log({ type: 'auth:refresh_token_reused' }),
    },
  ];
}

const {
  query: blocksQuery,
  blocking,
  unblockingId,
  block,
  unblock,
} = useNetworkBlocks();

const modalOpen = ref(false);
/** Remounts the form, so each opening starts anew. */
const modalKey = ref(0);
const networkToBlock = ref('');

function openModal(network = '') {
  networkToBlock.value = formatNetwork(network);
  modalKey.value++;
  modalOpen.value = true;
}
</script>

<template>
  <AdminPageControls>
    <AdminRangeTabs v-model="range" :ranges="RANGES" />
  </AdminPageControls>

  <div class="flex flex-col gap-10">
    <AdminLoad
      v-slot="{ data }"
      :query="anomalies"
      error="Couldn’t load the failed sign-ins."
    >
      <AdminFigures>
        <AdminFigure
          v-for="figure in figuresOf(data)"
          :key="figure.label"
          v-bind="figure"
        />
      </AdminFigures>

      <BaseSection
        title="Suspicious Networks"
        description="With at least 10 failures, or with failures at 3 or more accounts."
      >
        <AdminSecurityNetworks :networks="data.networks" @block="openModal" />
      </BaseSection>

      <BaseSection
        title="Targeted Accounts"
        description="Locked, or with at least 5 failures from different addresses."
      >
        <AdminSecurityAccounts :accounts="data.accounts" />
      </BaseSection>
    </AdminLoad>

    <BaseSection
      title="Blocked Networks"
      description="Nobody can sign in or sign up from them. Who is signed in already stays signed in."
    >
      <template #action>
        <BaseButton surface size="sm" @click="openModal()">
          Block Network
        </BaseButton>
      </template>
      <AdminLoad
        v-slot="{ data }"
        :query="blocksQuery"
        error="Couldn’t load the blocked networks."
      >
        <AdminSecurityBlocks
          :blocks="data"
          :unblocking-id="unblockingId"
          @unblock="unblock"
        />
      </AdminLoad>
    </BaseSection>
  </div>

  <AdminNetworkBlockModal
    v-if="modalKey"
    :key="modalKey"
    :open="modalOpen"
    :initial-network="networkToBlock"
    :loading="blocking"
    :block="block"
    @close="modalOpen = false"
  />
</template>
