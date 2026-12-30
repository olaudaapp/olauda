<script setup lang="ts">
import { ref } from 'vue';
import type { DatabaseStats } from '@/modules/admin/types';
import {
  formatDuration,
  formatNumber,
  plural,
} from '@/modules/admin/utils/format';
import AdminRows from './AdminRows.vue';

defineProps<{
  /** Null while `pg_stat_statements` is not loaded. */
  queries: DatabaseStats['slowQueries'] | null;
}>();

const COLUMNS = [
  { label: 'Query' },
  { label: 'Total', numeric: true },
  { label: 'Average', numeric: true },
  { label: 'Runs', numeric: true },
];

/** The one shown in full. */
const openQuery = ref<string | null>(null);

const toggle = (query: string) => {
  openQuery.value = openQuery.value === query ? null : query;
};
</script>

<template>
  <p v-if="!queries" class="type-secondary">
    pg_stat_statements isn’t loaded. Deploy the database again to record
    queries.
  </p>
  <p v-else-if="!queries.length" class="type-secondary">
    No query has run often enough yet.
  </p>
  <AdminRows
    v-else
    :items="queries"
    :item-key="({ query }) => query"
    :columns="COLUMNS"
  >
    <template #name="{ item: { query } }">
      <button
        type="button"
        class="block w-full text-left font-normal select-text max-md:after:absolute max-md:after:inset-0"
        :aria-expanded="openQuery === query"
        @click="toggle(query)"
      >
        <!-- Takes the width left instead of asking for its own. -->
        <code
          class="block w-0 min-w-full font-mono text-xs/5"
          :class="
            openQuery === query
              ? 'break-words whitespace-pre-wrap'
              : 'max-md:line-clamp-2 max-md:break-words max-md:whitespace-normal md:truncate'
          "
          >{{ query }}</code
        >
      </button>
    </template>
    <template #cells="{ item }">
      <td data-numeric class="align-top">{{ formatDuration(item.totalMs) }}</td>
      <td data-numeric class="align-top">{{ formatDuration(item.meanMs) }}</td>
      <td data-numeric class="align-top">{{ formatNumber(item.calls) }}</td>
    </template>
    <template #summary="{ item }">
      {{ formatDuration(item.totalMs) }} in {{ plural(item.calls, 'run') }},
      {{ formatDuration(item.meanMs) }} on average
    </template>
  </AdminRows>
</template>
