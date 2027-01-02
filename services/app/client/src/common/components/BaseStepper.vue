<script setup lang="ts">
import { MinusIcon, PlusIcon } from '@/common/icons';
import { clamp } from '@/common/utils/clamp';

const props = defineProps<{
  min: number;
  max: number;
  step: number;
  decrementLabel: string;
  incrementLabel: string;
}>();

const value = defineModel<number>({ required: true });

/** Lands on a multiple of the step, so a value off the grid falls back in line. */
function stepBy(direction: 1 | -1) {
  const { min, max, step } = props;
  const stepped =
    direction === 1
      ? Math.floor(value.value / step + 1) * step
      : Math.ceil(value.value / step - 1) * step;
  value.value = clamp(stepped, min, max);
}
</script>

<template>
  <span
    role="group"
    class="isolate flex items-stretch w-fit rounded-full bg-ghost-hover"
  >
    <!-- Both touch targets are wider than their halves. Minus lies over that of
         plus and moves its own outwards, so each half answers up to its edge. -->
    <BaseButton
      size="sm"
      :icon="MinusIcon"
      :disabled="value <= min"
      :aria-label="decrementLabel"
      class="z-1 rounded-r-none px-3 after:-ml-1"
      @click="stepBy(-1)"
    />
    <span aria-hidden="true" class="my-1.5 w-px bg-ghost-border" />
    <BaseButton
      size="sm"
      :icon="PlusIcon"
      :disabled="value >= max"
      :aria-label="incrementLabel"
      class="rounded-l-none px-3"
      @click="stepBy(1)"
    />
  </span>
</template>
