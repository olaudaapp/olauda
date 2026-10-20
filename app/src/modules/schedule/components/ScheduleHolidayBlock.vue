<script setup lang="ts">
defineProps<{
  /** A column, or on a phone the whole width, times included. */
  gridColumn: string;
  name: string;
  kind: string;
}>();
</script>

<template>
  <div
    class="flex flex-col items-center justify-center gap-1 rounded-lg bg-surface px-4 py-12 text-center [grid-row:2/-1]"
    :style="{ gridColumn }"
  >
    <span class="text-2xl font-bold text-balance text-on-ghost">
      {{ name }}
    </span>
    <span class="text-sm text-on-ghost-muted">{{ kind }}</span>
  </div>
</template>
