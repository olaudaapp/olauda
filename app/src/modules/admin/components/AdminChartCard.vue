<script setup lang="ts">
defineProps<{
  title: string;
  /** The chart in brief, e.g. its total, readable without pointing at anything. */
  summary?: string;
}>();
</script>

<template>
  <figure class="m-0 bg-ghost-hover rounded-xl py-2.5 px-4">
    <figcaption
      class="flex flex-wrap items-baseline justify-between gap-x-2 mb-4"
    >
      <h3 class="font-semibold">{{ title }}</h3>
      <span v-if="summary" class="text-base text-on-ghost-muted tabular-nums">
        {{ summary }}
      </span>
    </figcaption>

    <slot />
  </figure>
</template>
