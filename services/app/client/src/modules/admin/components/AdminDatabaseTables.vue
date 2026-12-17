<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { DatabaseStats } from '@/modules/admin/types';
import {
  formatByteChange,
  hasManyDeadRows,
} from '@/modules/admin/utils/databases';
import { formatByteSize } from '@/modules/admin/utils/metricFormat';

defineProps<{
  tables: DatabaseStats['tables'];
}>();

const { t, n, locale } = useI18n();
</script>

<template>
  <BaseTableWrapper>
    <table>
      <thead>
        <tr>
          <th>{{ t('admin.databases.tables.columns.name') }}</th>
          <th>{{ t('admin.databases.tables.columns.size') }}</th>
          <th>{{ t('admin.databases.columns.growth') }}</th>
          <th>{{ t('admin.databases.tables.columns.rows') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="table in tables" :key="table.name">
          <td class="font-mono">{{ table.name }}</td>
          <td class="tabular-nums font-semibold">
            {{ formatByteSize(table.totalBytes, locale) }}
          </td>
          <td class="tabular-nums">
            {{
              table.growthBytes == null
                ? '—'
                : formatByteChange(table.growthBytes, locale)
            }}
          </td>
          <td class="tabular-nums">
            {{ n(table.liveRows) }}
            <span
              v-if="hasManyDeadRows(table)"
              class="block text-sm font-semibold text-danger"
            >
              {{
                t(
                  'admin.databases.tables.dead_rows',
                  { count: n(table.deadRows) },
                  table.deadRows,
                )
              }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </BaseTableWrapper>
</template>
