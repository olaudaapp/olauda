<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useNow } from '@vueuse/core';
import AdminFigure from '@/modules/admin/components/AdminFigure.vue';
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

    <BaseLoading v-if="loading" />
    <BaseLoadError v-else-if="failed" @retry="load">
      {{ t('admin.databases.errors.load') }}
    </BaseLoadError>
    <template v-else-if="stats">
      <dl class="grid grid-cols-2 gap-4 md:grid-cols-3">
        <AdminFigure
          v-for="figure in figures"
          :key="figure.key"
          :label="t(`admin.databases.figures.${figure.key}`)"
          :value="figure.value"
          :detail="figure.detail"
          class="last:col-span-2 md:last:col-span-1"
        />
      </dl>

      <ul v-if="notices.length" class="flex flex-col gap-1 p-0 list-none">
        <li
          v-for="notice in notices"
          :key="notice.kind"
          class="text-sm font-semibold text-danger"
        >
          {{ noticeText(notice) }}
        </li>
      </ul>

      <BaseSection :title="t('admin.databases.tables.title')">
        <AdminDatabaseTables :tables="stats.tables" />
      </BaseSection>

      <BaseSection :title="t('admin.databases.queries.title')">
        <p v-if="stats.slowQueries == null" class="type-secondary">
          {{ t('admin.databases.queries.unavailable') }}
        </p>
        <AdminDatabaseQueries v-else :queries="stats.slowQueries" />
      </BaseSection>
    </template>
  </div>
</template>
