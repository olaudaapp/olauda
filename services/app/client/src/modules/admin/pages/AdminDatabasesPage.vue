<script setup lang="ts">
import { computed } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { useMinuteClock } from '@/common/composables/useMinuteClock';
import AdminDatabaseQueries from '@/modules/admin/components/AdminDatabaseQueries.vue';
import AdminDatabaseTables from '@/modules/admin/components/AdminDatabaseTables.vue';
import AdminFigure from '@/modules/admin/components/AdminFigure.vue';
import AdminFigures from '@/modules/admin/components/AdminFigures.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminPageControls from '@/modules/admin/components/AdminPageControls.vue';
import { useAdminAttention } from '@/modules/admin/composables/useAdminAttention';
import { useRouteQueryState } from '@/modules/admin/composables/useRouteQueryState';
import type { DatabaseStats } from '@/modules/admin/types';
import { databasesQuery } from '@/modules/admin/utils/adminQueries';
import {
  DATABASE_LABELS,
  type DatabaseName,
} from '@/modules/admin/utils/databases';
import {
  capitalize,
  formatAgo,
  formatByteChange,
  formatByteSize,
  formatDayTime,
  formatShare,
} from '@/modules/admin/utils/format';

const NAMES = Object.keys(DATABASE_LABELS) as DatabaseName[];

const { params, setParams } = useRouteQueryState<{ database: DatabaseName }>({
  defaults: { database: 'app' },
  rules: { database: NAMES },
});
const query = useQuery(databasesQuery());
const now = useMinuteClock();
const { needsLook } = useAdminAttention();

const tabs = computed(() =>
  NAMES.map((id) => ({ id, label: DATABASE_LABELS[id] })),
);

function figuresOf(name: DatabaseName, stats: DatabaseStats) {
  const { latestBackup: backup, pool } = stats;
  return [
    {
      label: 'Size',
      value: formatByteSize(stats.sizeBytes),
      detail:
        stats.growthBytes == null
          ? undefined
          : `${formatByteChange(stats.growthBytes)} in 7 days`,
    },
    {
      label: 'Last Backup',
      value: backup
        ? capitalize(formatAgo(backup.completedAt, now.value))
        : 'None',
      detail: backup
        ? `${formatDayTime(backup.completedAt)}, ${formatByteSize(backup.sizeBytes)}`
        : undefined,
      danger: needsLook(`${name}Backup`),
    },
    {
      label: 'Connections',
      value: `${stats.connections}`,
      detail: `Of ${stats.maxConnections}`,
      danger: needsLook(`${name}Connections`),
    },
    {
      label: 'Pool in Use',
      value: `${pool.size - pool.idle}`,
      detail: `Of ${pool.max}, ${pool.size} open`,
      danger: needsLook(`${name}Pool`),
    },
    {
      label: 'Read from Memory',
      value:
        stats.cacheHitRatio == null ? null : formatShare(stats.cacheHitRatio),
      detail: 'Of all reads',
      danger: needsLook(`${name}CacheHits`),
    },
  ];
}
</script>

<template>
  <AdminPageControls>
    <BaseTabs
      label="Database"
      :items="tabs"
      :active-id="params.database"
      @change="(id) => setParams({ database: id as DatabaseName })"
    />
  </AdminPageControls>

  <AdminLoad
    v-slot="{ data }"
    :query="query"
    error="Couldn’t load the databases."
  >
    <div :key="params.database" class="flex flex-col gap-10">
      <AdminFigures>
        <AdminFigure
          v-for="figure in figuresOf(params.database, data[params.database])"
          :key="figure.label"
          v-bind="figure"
        />
      </AdminFigures>

      <BaseSection title="Largest Tables">
        <AdminDatabaseTables :tables="data[params.database].tables" />
      </BaseSection>

      <BaseSection
        title="Heaviest Queries"
        description="By the time they took in total since the statistics began."
      >
        <AdminDatabaseQueries
          :queries="data[params.database].slowQueries ?? null"
        />
      </BaseSection>
    </div>
  </AdminLoad>
</template>
