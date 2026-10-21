<script setup lang="ts">
withDefaults(
  defineProps<{
    gridColumn: number;
    label: string;
    /** Shown below the weekday, circled on the current day. */
    date?: string;
    /** A line below the label of a header without a date. */
    subline?: string;
    isCurrent?: boolean;
    isClickable?: boolean;
    /** A phone shows one day, so its header spans the time column and never dims. */
    standalone?: boolean;
  }>(),
  {
    date: undefined,
    subline: undefined,
    isCurrent: false,
    isClickable: false,
    standalone: false,
  },
);

defineSlots<{
  /** Painted behind the label, for a header that stays on screen. */
  backdrop?(): unknown;
}>();
</script>

<template>
  <div
    class="px-2 pb-1 pt-3 text-center font-medium text-base text-on-ghost [grid-row:1]"
    :class="{
      'flex flex-col items-center gap-1': date,
      'cursor-pointer select-none transition-colors hover:text-on-ghost':
        isClickable,
    }"
    :style="{ gridColumn: standalone ? '1 / -1' : gridColumn }"
  >
    <slot name="backdrop" />
    <template v-if="date">
      <span class="text-sm text-on-ghost-muted">{{ label }}</span>
      <span
        class="flex size-10 items-center justify-center rounded-full text-lg font-bold tabular-nums"
        :class="isCurrent ? 'bg-accent text-on-accent' : 'text-on-ghost'"
        :aria-current="isCurrent ? 'date' : undefined"
      >
        {{ date }}
      </span>
    </template>
    <template v-else>
      {{ label }}
      <span
        v-if="subline"
        class="block text-sm font-normal text-on-ghost-muted"
      >
        {{ subline }}
      </span>
    </template>
  </div>
</template>
