<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { DatabaseStats } from '@/modules/admin/types';
import { formatQueryTime } from '@/modules/admin/utils/databases';

defineProps<{
  queries: NonNullable<DatabaseStats['slowQueries']>;
}>();

const { t, n, locale } = useI18n();
</script>

<template>
  <p v-if="!queries.length" class="m-0 text-sm text-on-ghost-muted">
    {{ t('admin.databases.queries.empty') }}
  </p>
  <BaseTableWrapper v-else>
    <table>
      <thead>
        <tr>
          <th>{{ t('admin.databases.queries.columns.query') }}</th>
          <th>{{ t('admin.databases.queries.columns.mean') }}</th>
          <th>{{ t('admin.databases.queries.columns.calls') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="query in queries" :key="query.query">
          <td class="max-w-xl">
            <code
              class="block font-mono text-xs truncate select-all"
              :title="query.query"
              >{{ query.query }}</code
            >
          </td>
          <td class="tabular-nums font-semibold">
            {{ formatQueryTime(query.meanMs, locale) }}
          </td>
          <td class="tabular-nums">{{ n(query.calls) }}</td>
        </tr>
      </tbody>
    </table>
  </BaseTableWrapper>
</template>
