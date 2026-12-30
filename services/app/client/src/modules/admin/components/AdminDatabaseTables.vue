<script setup lang="ts">
import type { DatabaseStats } from '@/modules/admin/types';
import { hasManyDeadRows } from '@/modules/admin/utils/databases';
import {
  formatByteChange,
  formatByteSize,
  formatNumber,
  plural,
} from '@/modules/admin/utils/format';
import AdminRows from './AdminRows.vue';

defineProps<{ tables: DatabaseStats['tables'] }>();

const COLUMNS = [
  { label: 'Table' },
  { label: 'Size', numeric: true },
  { label: 'In 7 Days', numeric: true },
  { label: 'Rows', numeric: true },
  { label: 'Dead Rows', numeric: true },
];
</script>

<template>
  <AdminRows :items="tables" :item-key="({ name }) => name" :columns="COLUMNS">
    <template #name="{ item }">
      <span class="font-mono text-sm/5 md:text-xs">{{ item.name }}</span>
    </template>
    <template #cells="{ item }">
      <td data-numeric>{{ formatByteSize(item.totalBytes) }}</td>
      <td data-numeric>
        {{
          item.growthBytes == null ? '–' : formatByteChange(item.growthBytes)
        }}
      </td>
      <td data-numeric>{{ formatNumber(item.liveRows) }}</td>
      <td
        data-numeric
        :class="{ 'font-semibold text-danger': hasManyDeadRows(item) }"
      >
        {{ formatNumber(item.deadRows) }}
      </td>
    </template>
    <template #summary="{ item }">
      {{ plural(item.liveRows, 'row')
      }}<template v-if="item.deadRows"
        >,
        <span :class="{ 'font-semibold text-danger': hasManyDeadRows(item) }"
          >{{ formatNumber(item.deadRows) }} dead</span
        ></template
      ><template v-if="item.growthBytes != null"
        >, {{ formatByteChange(item.growthBytes) }} in 7 days</template
      >
    </template>
    <template #end="{ item }">
      <span class="tabular-nums">{{ formatByteSize(item.totalBytes) }}</span>
    </template>
  </AdminRows>
</template>
