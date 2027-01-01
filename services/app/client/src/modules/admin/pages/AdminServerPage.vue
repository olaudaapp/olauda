<script setup lang="ts">
import { computed } from 'vue';
import { keepPreviousData, useQuery } from '@tanstack/vue-query';
import AdminFigure from '@/modules/admin/components/AdminFigure.vue';
import AdminFigures from '@/modules/admin/components/AdminFigures.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminPageControls from '@/modules/admin/components/AdminPageControls.vue';
import AdminRangeTabs from '@/modules/admin/components/AdminRangeTabs.vue';
import AdminTimeSeriesChart from '@/modules/admin/components/AdminTimeSeriesChart.vue';
import { useAdminAttention } from '@/modules/admin/composables/useAdminAttention';
import { useRouteQueryState } from '@/modules/admin/composables/useRouteQueryState';
import type { Concern, MetricsRange } from '@/modules/admin/types';
import { serverMetricsQuery } from '@/modules/admin/utils/adminQueries';
import {
  cpuShare,
  diskShare,
  memoryShare,
} from '@/modules/admin/utils/capacity';
import {
  formatByteRate,
  formatByteSize,
  formatPercent,
  formatShare,
  plural,
} from '@/modules/admin/utils/format';
import { LOAD_ERRORS } from '@/modules/admin/utils/serverMetrics';

const RANGES: readonly MetricsRange[] = ['1h', '24h', '7d', '28d'];

const { params, setParams } = useRouteQueryState<{ range: MetricsRange }>({
  defaults: { range: '24h' },
  rules: { range: RANGES },
});
const range = computed({
  get: () => params.value.range,
  set: (next) => void setParams({ range: next }),
});

// Another range keeps the charts on screen, dimmed, until it arrived.
const query = useQuery(
  computed(() => ({
    ...serverMetricsQuery(range.value),
    placeholderData: keepPreviousData,
  })),
);
// How things are now, whatever range the charts cover.
const current = useQuery(serverMetricsQuery('1h'));
const { needsLook } = useAdminAttention();

const figures = computed(() => {
  const metrics = current.data.value;
  const figure = (
    label: string,
    concern: Concern,
    share: number | null,
    detail?: string,
  ) => ({
    label,
    value: share === null ? null : formatShare(share),
    detail,
    danger: needsLook(concern),
  });
  const total = (bytes: number | null | undefined) =>
    bytes ? `Of ${formatByteSize(bytes)}` : undefined;

  return [
    figure(
      'CPU Now',
      'cpu',
      metrics ? cpuShare(metrics) : null,
      metrics?.load ? `Of ${plural(metrics.load.cores, 'core')}` : undefined,
    ),
    figure(
      'Memory Now',
      'memory',
      metrics ? memoryShare(metrics) : null,
      total(metrics?.memoryTotalBytes),
    ),
    figure(
      'Disk',
      'disk',
      metrics ? diskShare(metrics) : null,
      metrics?.disk
        ? `${formatByteSize(metrics.disk.totalBytes - metrics.disk.usedBytes)} left of ${formatByteSize(metrics.disk.totalBytes)}`
        : undefined,
    ),
  ];
});
</script>

<template>
  <AdminPageControls>
    <AdminRangeTabs v-model="range" :ranges="RANGES" />
  </AdminPageControls>

  <div class="flex flex-col gap-8">
    <AdminFigures>
      <AdminFigure
        v-for="figure in figures"
        :key="figure.label"
        v-bind="figure"
      />
    </AdminFigures>

    <AdminLoad
      v-slot="{ data }"
      :query="query"
      error="Couldn’t load the server’s metrics."
    >
      <div
        class="flex flex-col gap-4 transition-opacity"
        :class="{ 'opacity-60': query.isPlaceholderData.value }"
        :aria-busy="query.isPlaceholderData.value"
      >
        <BaseLoadError v-if="!data.load" @retry="query.refetch()">
          {{ LOAD_ERRORS[data.loadError ?? 'HETZNER_UNREACHABLE'] }}
        </BaseLoadError>
        <AdminTimeSeriesChart
          v-if="data.load"
          title="CPU, All Cores"
          :series="[{ label: 'CPU', points: data.load.cpu }]"
          :start="data.start"
          :end="data.end"
          :max="100"
          :format="formatPercent"
        />
        <AdminTimeSeriesChart
          title="Memory"
          :series="[{ label: 'Memory', points: data.memory }]"
          :start="data.start"
          :end="data.end"
          :max="data.memoryTotalBytes ?? undefined"
          :format="formatByteSize"
        />
        <AdminTimeSeriesChart
          v-if="data.load"
          title="Network"
          :series="[
            { label: 'Received', points: data.load.networkIn },
            { label: 'Sent', points: data.load.networkOut },
          ]"
          :start="data.start"
          :end="data.end"
          :format="formatByteRate"
        />
      </div>
    </AdminLoad>
  </div>
</template>
