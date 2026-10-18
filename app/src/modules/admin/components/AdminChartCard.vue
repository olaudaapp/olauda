<script setup lang="ts">
defineProps<{
  title: string;
  /** The chart in brief, e.g. its total, readable without pointing at anything. */
  summary?: string;
}>();
</script>

<template>
  <figure
    class="m-0 rounded-xl border border-ghost-border bg-surface shadow-input px-4 py-3"
  >
    <figcaption
      class="flex flex-wrap items-baseline justify-between gap-x-2 mb-3"
    >
      <span class="font-semibold">{{ title }}</span>
      <span v-if="summary" class="text-sm text-on-ghost-muted tabular-nums">
        {{ summary }}
      </span>
    </figcaption>

    <slot />
  </figure>
</template>
