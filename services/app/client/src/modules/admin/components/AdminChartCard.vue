<script setup lang="ts">
defineProps<{
  title: string;
  /** The chart in brief, e.g. its total, readable without pointing at anything. */
  summary?: string;
}>();
</script>

<template>
  <figure class="min-w-0 rounded-xl bg-ghost-hover px-4 py-3">
    <figcaption
      class="mb-3 flex flex-wrap items-baseline justify-between gap-x-3"
    >
      <span class="font-medium">{{ title }}</span>
      <span v-if="summary" class="type-secondary tabular-nums">{{
        summary
      }}</span>
    </figcaption>

    <slot />
  </figure>
</template>
