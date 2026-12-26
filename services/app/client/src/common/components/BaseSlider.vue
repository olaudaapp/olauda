<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{ min?: number; max?: number; step?: number }>(),
  { min: 0, max: 1, step: 0.01 },
);

const value = defineModel<number>({ required: true });

const filled = computed(
  () => (value.value - props.min) / (props.max - props.min),
);
</script>

<template>
  <input
    v-model.number="value"
    type="range"
    :min="min"
    :max="max"
    :step="step"
    class="slider"
    :style="{ '--filled': filled }"
  />
</template>

<style scoped>
/* The two engines name the parts differently, and one selector that either
   does not know drops the whole rule, so each part is written twice. */
.slider {
  --thumb: calc(var(--spacing) * 5);
  --track: linear-gradient(var(--color-action) 0 0) 0 /
    calc(var(--thumb) / 2 + (100% - var(--thumb)) * var(--filled)) 100%
    no-repeat var(--color-ghost-press);

  appearance: none;
  height: calc(var(--spacing) * 8);
  margin: 0;
  background: none;
  cursor: pointer;
  touch-action: none;
  outline: none;
}

.slider::-webkit-slider-runnable-track {
  height: calc(var(--spacing) * 1);
  border-radius: var(--radius-full);
  background: var(--track);
}

.slider::-moz-range-track {
  height: calc(var(--spacing) * 1);
  border-radius: var(--radius-full);
  background: var(--track);
}

.slider::-webkit-slider-thumb {
  appearance: none;
  width: var(--thumb);
  height: var(--thumb);
  margin-top: calc(var(--spacing) * -2);
  border-radius: var(--radius-full);
  background: var(--color-action);
}

.slider::-moz-range-thumb {
  width: var(--thumb);
  height: var(--thumb);
  border: 0;
  border-radius: var(--radius-full);
  background: var(--color-action);
}

.slider:focus-visible::-webkit-slider-thumb {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.slider:focus-visible::-moz-range-thumb {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}
</style>
