<script setup lang="ts">
import AdminChartSwatch from './AdminChartSwatch.vue';

defineProps<{
  items: readonly {
    label: string;
    /** What the series comes to over the whole chart. */
    summary: string;
    /** The class that colours its swatch. */
    swatch: string;
  }[];
  /** What the numbers are, such as averages. */
  note?: string;
}>();
</script>

<template>
  <ul class="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-sm">
    <li
      v-for="item in items"
      :key="item.label"
      class="flex items-center gap-1.5"
    >
      <AdminChartSwatch :class="item.swatch" />
      <span class="text-on-ghost-muted">{{ item.label }}</span>
      <span class="font-medium tabular-nums">{{ item.summary }}</span>
    </li>
    <li v-if="note" class="text-on-ghost-muted">{{ note }}</li>
  </ul>
</template>
