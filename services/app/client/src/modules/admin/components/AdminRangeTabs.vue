<script setup lang="ts" generic="Range extends string">
defineProps<{ ranges: readonly Range[] }>();

const range = defineModel<Range>({ required: true });

const LABELS: Record<string, string> = {
  '1h': '1 h',
  '24h': '24 h',
  '7d': '7 Days',
  '28d': '28 Days',
};
</script>

<!-- How far back a page looks. -->
<template>
  <BaseTabs
    label="Time Range"
    :items="ranges.map((id) => ({ id, label: LABELS[id] ?? id }))"
    :active-id="range"
    @change="(id) => (range = id as Range)"
  />
</template>
