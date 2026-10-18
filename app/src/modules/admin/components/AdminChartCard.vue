<script setup lang="ts">
defineProps<{
  title: string;
  /** The chart in brief, e.g. its total, readable without pointing at anything. */
  summary?: string;
}>();
</script>

<template>
  <figure class="m-0 bg-ghost-hover rounded-xl py-2.5 px-4">
    <figcaption class="flex flex-wrap justify-between gap-x-2 mb-4">
      <div class="text-base font-medium">{{ title }}</div>
      <h3 v-if="summary" class="text-base tabular-nums">
        {{ summary }}
      </h3>
    </figcaption>

    <slot />
  </figure>
</template>
