<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import type { DividerTone } from '@/modules/schedule/utils/deadlines';

const props = withDefaults(
  defineProps<{
    gridColumn: number;
    gridRow: number;
    label: string;
    /** Where now is, so it carries on from the now marker's label. */
    isNow?: boolean;
    tone?: DividerTone;
    /** Makes the divider open a destination (such as a deadline's task). */
    to?: RouteLocationRaw;
  }>(),
  {
    isNow: false,
    tone: 'default',
    to: undefined,
  },
);

const textClass = computed(() => {
  if (props.tone === 'success') {
    return props.isNow ? 'text-success font-medium' : 'text-success';
  }
  if (props.tone === 'danger') return 'text-danger font-medium';
  return props.isNow ? 'text-accent font-medium' : 'text-on-ghost-muted';
});

const leftLineClass = computed(() => {
  if (props.tone === 'success') return 'bg-success';
  if (props.tone === 'danger') return 'bg-danger';
  return props.isNow ? 'bg-accent' : 'bg-ghost-border';
});

const rightLineClass = computed(() => {
  if (props.tone === 'success') {
    return props.isNow
      ? 'bg-linear-to-r from-success to-transparent'
      : 'bg-success';
  }
  if (props.tone === 'danger') {
    return props.isNow
      ? 'bg-linear-to-r from-danger to-transparent'
      : 'bg-danger';
  }
  return props.isNow
    ? 'bg-linear-to-r from-accent to-transparent'
    : 'bg-ghost-border';
});
</script>

<template>
  <component
    :is="to ? RouterLink : 'div'"
    :to="to"
    :title="to ? label : undefined"
    class="group/divider flex min-w-0 items-center gap-2 text-xs whitespace-nowrap tabular-nums transition-colors duration-300"
    :class="[
      textClass,
      to &&
        'rounded-md py-1 -my-1 outline-none focus-visible:shadow-focus-ring',
    ]"
    :style="{ gridColumn, gridRow }"
  >
    <span class="h-px flex-1 min-w-3" :class="leftLineClass" />
    <span
      class="min-w-0 truncate"
      :class="to && '[@media(hover:hover)]:group-hover/divider:underline'"
    >
      {{ label }}
    </span>
    <span class="h-px flex-1 min-w-3" :class="rightLineClass" />
  </component>
</template>
