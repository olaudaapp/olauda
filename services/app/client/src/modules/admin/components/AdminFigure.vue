<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router';

defineProps<{
  label: string;
  /** Null while it is not known. */
  value: string | null;
  /** What the value alone leaves open. */
  detail?: string;
  /** It needs a look. */
  danger?: boolean;
  /** The page that tells more. */
  to?: RouteLocationRaw;
}>();
</script>

<!-- One of the numbers a page opens with. -->
<template>
  <component
    :is="to ? RouterLink : 'div'"
    :to="to"
    class="flex min-w-0 flex-col gap-1"
    :class="to && '-mx-3 -my-2 rounded-xl px-3 py-2 hover-fill'"
  >
    <span class="type-secondary">{{ label }}</span>
    <span
      class="text-2xl font-bold tabular-nums"
      :class="danger ? 'text-danger' : 'text-on-ghost'"
      >{{ value ?? '–' }}</span
    >
    <span v-if="detail" class="type-secondary tabular-nums">{{ detail }}</span>
  </component>
</template>
