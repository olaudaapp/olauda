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
  type DatabaseNotice,
  databaseNoticesOf,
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

const notices = computed(() =>
  stats.value ? databaseNoticesOf(stats.value, now.value) : [],
);

function noticeText(notice: DatabaseNotice) {
  switch (notice.kind) {
    case 'backup_missing':
      return t('admin.databases.notices.backup_missing');
    case 'backup_overdue':
      return t('admin.databases.notices.backup_overdue');
    case 'connections_busy':
      return t('admin.databases.notices.connections_busy', {
        used: n(notice.used),
        limit: n(notice.limit),
      });
    case 'pool_busy':
      return t('admin.databases.notices.pool_busy', {
        used: n(notice.used),
        limit: n(notice.limit),
      });
    case 'cache_hits_low':
      return t('admin.databases.notices.cache_hits_low', {
        ratio: formatPercent(notice.ratio * 100, locale.value),
      });
  }
}

const figures = computed(() => {
  const s = stats.value;
  if (!s) return [];
  const backup = s.latestBackup;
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
      key: 'backup',
      value: backup ? fmtDateTime(backup.completedAt) : '—',
      detail: backup
        ? formatByteSize(backup.sizeBytes, locale.value)
        : undefined,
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
      :label="t('admin.databases.title')"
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
      <dl class="grid grid-cols-2 gap-4 m-0 md:grid-cols-3">
        <div
          v-for="figure in figures"
          :key="figure.key"
          class="flex flex-col gap-1 rounded-xl border border-ghost-border bg-surface px-4 py-3 last:col-span-2 md:last:col-span-1"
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

      <ul v-if="notices.length" class="flex flex-col gap-1 m-0 p-0 list-none">
        <li
          v-for="notice in notices"
          :key="notice.kind"
          class="text-sm font-semibold text-danger"
        >
          {{ noticeText(notice) }}
        </li>
      </ul>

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
