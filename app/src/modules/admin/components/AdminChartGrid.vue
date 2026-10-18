<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  /** The values the gridlines mark, from 0 up to `top`. */
  ticks: number[];
  top: number;
  format: (value: number) => string;
}>();

defineSlots<{
  /** The marks, positioned so they draw over the gridlines. */
  default(): unknown;
  /** Labels below the plot, as wide as it. */
  axis?(): unknown;
}>();

const lines = computed(() =>
  props.ticks.map((value) => ({
    value,
    top: `${(1 - value / props.top) * 100}%`,
    label: props.format(value),
  })),
);
</script>

<template>
  <div class="grid grid-cols-[auto_1fr] mt-2">
    <div
      v-if="lines.length"
      class="relative pr-2 text-2xs text-on-ghost-subtle tabular-nums text-right"
    >
      <!-- Takes the widest label's width; the visible ones are centred on their lines. -->
      <div class="invisible h-0 overflow-hidden">
        <div v-for="line in lines" :key="line.value">{{ line.label }}</div>
      </div>
      <span
        v-for="line in lines"
        :key="line.value"
        class="absolute right-2 -translate-y-1/2 whitespace-nowrap"
        :style="{ top: line.top }"
      >
        {{ line.label }}
      </span>
    </div>

    <div class="col-start-2 relative h-24 border-b border-ghost-border">
      <template v-for="line in lines" :key="line.value">
        <div
          v-if="line.value"
          class="absolute inset-x-0 border-t border-ghost-border"
          :style="{ top: line.top }"
        />
      </template>
      <slot />
    </div>

    <div v-if="$slots.axis" class="col-start-2 mt-1">
      <slot name="axis" />
    </div>
  </div>
</template>
