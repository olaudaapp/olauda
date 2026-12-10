<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { DatabaseStats } from '@/modules/admin/types';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import { formatByteChange } from '@/modules/admin/utils/databases';
import { formatByteSize } from '@/modules/admin/utils/metricFormat';

defineProps<{
  tables: DatabaseStats['tables'];
}>();

const { t, n, locale } = useI18n();
const { fmtDateTime } = useAdminFormat();
</script>

<template>
  <BaseTableWrapper>
    <table>
      <thead>
        <tr>
          <th>{{ t('admin.databases.tables.columns.name') }}</th>
          <th>{{ t('admin.databases.tables.columns.total') }}</th>
          <th>{{ t('admin.databases.tables.columns.data') }}</th>
          <th>{{ t('admin.databases.tables.columns.indexes') }}</th>
          <th>{{ t('admin.databases.columns.growth') }}</th>
          <th>{{ t('admin.databases.tables.columns.rows') }}</th>
          <th>{{ t('admin.databases.tables.columns.dead_rows') }}</th>
          <th>{{ t('admin.databases.tables.columns.vacuumed') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="table in tables" :key="table.name">
          <td class="font-mono">{{ table.name }}</td>
          <td class="tabular-nums font-semibold">
            {{ formatByteSize(table.totalBytes, locale) }}
          </td>
          <td class="tabular-nums">
            {{ formatByteSize(table.tableBytes, locale) }}
          </td>
          <td class="tabular-nums">
            {{ formatByteSize(table.indexBytes, locale) }}
          </td>
          <td class="tabular-nums">
            {{
              table.growthBytes == null
                ? '—'
                : formatByteChange(table.growthBytes, locale)
            }}
          </td>
          <td class="tabular-nums">{{ n(table.liveRows) }}</td>
          <td class="tabular-nums">{{ n(table.deadRows) }}</td>
          <td class="tabular-nums">
            {{ table.lastVacuumAt ? fmtDateTime(table.lastVacuumAt) : '—' }}
          </td>
        </tr>
      </tbody>
    </table>
  </BaseTableWrapper>
</template>
