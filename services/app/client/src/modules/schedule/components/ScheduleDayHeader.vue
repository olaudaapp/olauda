<script setup lang="ts">
withDefaults(
  defineProps<{
    gridColumn: number;
    label: string;
    sublines?: readonly string[];
    isClickable?: boolean;
    /** A phone shows one day, so its header spans the time column and never dims. */
    standalone?: boolean;
  }>(),
  {
    sublines: () => [],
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
      'cursor-pointer select-none transition-colors hover:text-on-ghost':
        isClickable,
    }"
    :style="{ gridColumn: standalone ? '1 / -1' : gridColumn }"
  >
    <slot name="backdrop" />
    {{ label }}
    <span
      v-if="sublines.length"
      class="flex flex-wrap justify-center gap-x-3 text-sm font-normal text-on-ghost-muted"
    >
      <span v-for="subline in sublines" :key="subline">{{ subline }}</span>
    </span>
  </div>
</template>
