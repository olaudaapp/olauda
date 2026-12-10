<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useNow } from '@vueuse/core';
import AdminDatabaseQueries from '@/modules/admin/components/AdminDatabaseQueries.vue';
import AdminDatabaseTables from '@/modules/admin/components/AdminDatabaseTables.vue';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import {
  DATABASE_NAMES,
  isDatabaseName,
  useDatabases,
} from '@/modules/admin/composables/useDatabases';
import {
  backupStateOf,
  formatByteChange,
} from '@/modules/admin/utils/databases';
import {
  formatByteSize,
  formatPercent,
} from '@/modules/admin/utils/metricFormat';

const { t, n, locale } = useI18n();
const { fmtDateTime } = useAdminFormat();
const { database, stats, loading, failed, setDatabase, load } = useDatabases();
// A minute is fine enough to tell when a backup is overdue.
const now = useNow({ interval: 60_000 });

const databaseItems = computed(() =>
  DATABASE_NAMES.map((id) => ({
    id,
    label: t(`admin.databases.names.${id}`),
  })),
);

function onDatabaseChange(id: string) {
  if (isDatabaseName(id)) void setDatabase(id);
}

const backupState = computed(() =>
  stats.value ? backupStateOf(stats.value.backups, now.value) : 'ok',
);

const figures = computed(() => {
  const s = stats.value;
  if (!s) return [];
  return [
    {
      key: 'size',
      value: formatByteSize(s.sizeBytes, locale.value),
      detail:
        s.growthBytes == null
          ? undefined
          : t('admin.databases.figures.growth', {
              change: formatByteChange(s.growthBytes, locale.value),
            }),
    },
    {
      key: 'connections',
      value: t('admin.databases.figures.of', {
        value: n(s.connections),
        limit: n(s.maxConnections),
      }),
    },
    {
      key: 'pool',
      value: t('admin.databases.figures.of', {
        value: n(s.pool.size - s.pool.idle),
        limit: n(s.pool.max),
      }),
      detail: t('admin.databases.figures.idle', s.pool.idle),
    },
    {
      key: 'cache_hits',
      value:
        s.cacheHitRatio == null
          ? '—'
          : formatPercent(s.cacheHitRatio * 100, locale.value),
    },
  ];
});
</script>

<template>
  <BasePageHeader>{{ t('admin.databases.title') }}</BasePageHeader>
  <div class="flex flex-col gap-6">
    <BaseTabs
      :items="databaseItems"
      :active-id="database"
      @change="onDatabaseChange"
    />

    <div v-if="loading" class="flex justify-center p-4">
      <BaseSpinner on="ghost" size="20px" />
    </div>
    <div v-else-if="failed" class="flex justify-center p-4">
      <BaseButton variant="ghost" @click="load">
        {{ t('common.actions.retry') }}
      </BaseButton>
    </div>
    <template v-else-if="stats">
      <dl class="grid grid-cols-2 gap-4 m-0 md:grid-cols-4">
        <div
          v-for="figure in figures"
          :key="figure.key"
          class="flex flex-col gap-1 rounded-xl border border-ghost-border bg-surface px-4 py-3"
        >
          <dt class="text-sm text-on-ghost-muted">
            {{ t(`admin.databases.figures.${figure.key}`) }}
          </dt>
          <dd class="m-0 text-2xl font-bold tabular-nums">
            {{ figure.value }}
          </dd>
          <dd
            v-if="figure.detail"
            class="m-0 text-sm text-on-ghost-muted tabular-nums"
          >
            {{ figure.detail }}
          </dd>
        </div>
      </dl>

      <section class="flex flex-col gap-2">
        <h2 class="m-0 text-base font-semibold">
          {{ t('admin.databases.backups.title') }}
        </h2>
        <p
          v-if="backupState !== 'ok'"
          class="m-0 text-sm font-semibold text-danger"
        >
          {{ t(`admin.databases.backups.${backupState}`) }}
        </p>
        <ul
          v-if="stats.backups.length"
          class="m-0 p-0 list-none divide-y divide-ghost-border"
        >
          <li
            v-for="backup in stats.backups"
            :key="backup.name"
            class="flex items-baseline justify-between gap-3 py-2 text-sm"
          >
            <span class="font-mono truncate">{{ backup.name }}</span>
            <span class="shrink-0 tabular-nums text-on-ghost-muted">
              {{ fmtDateTime(backup.completedAt) }} ·
              {{ formatByteSize(backup.sizeBytes, locale) }}
            </span>
          </li>
        </ul>
      </section>

      <section class="flex flex-col gap-2">
        <h2 class="m-0 text-base font-semibold">
          {{ t('admin.databases.tables.title') }}
        </h2>
        <AdminDatabaseTables :tables="stats.tables" />
      </section>

      <section class="flex flex-col gap-2">
        <h2 class="m-0 text-base font-semibold">
          {{ t('admin.databases.queries.title') }}
        </h2>
        <p
          v-if="stats.slowQueries == null"
          class="m-0 text-sm text-on-ghost-muted"
        >
          {{ t('admin.databases.queries.unavailable') }}
        </p>
        <AdminDatabaseQueries v-else :queries="stats.slowQueries" />
      </section>
    </template>
  </div>
</template>
