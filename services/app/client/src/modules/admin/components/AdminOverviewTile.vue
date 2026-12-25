<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';
import { ChevronRight } from '@lucide/vue';

defineProps<{
  label: string;
  /** The page that shows this in detail. */
  to: RouteLocationRaw;
}>();
</script>

<template>
  <RouterLink
    :to="to"
    class="flex flex-col gap-2 rounded-2xl px-5 py-3 text-on-ghost transition-hover hover:bg-ghost-hover active:bg-ghost-hover press:bg-ghost-press"
  >
    <span
      class="flex items-center justify-between gap-2 text-base font-medium text-on-ghost-muted"
    >
      {{ label }}
      <ChevronRight class="shrink-0" :size="18" aria-hidden="true" />
    </span>
    <slot />
  </RouterLink>
</template>
