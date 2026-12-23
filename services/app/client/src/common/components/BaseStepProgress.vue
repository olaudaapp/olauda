<script setup lang="ts">
defineProps<{
  /** The step on screen, counted from 1. */
  current: number;
  total: number;
  label: string;
}>();
</script>

<template>
  <div
    class="flex items-center gap-1.5"
    role="progressbar"
    :aria-valuenow="current"
    aria-valuemin="1"
    :aria-valuemax="total"
    :aria-label="label"
  >
    <span
      v-for="step in total"
      :key="step"
      class="h-1 flex-1 rounded-full transition-colors duration-300 ease-out"
      :class="step <= current ? 'bg-action' : 'bg-ghost-border'"
    />
  </div>
</template>
