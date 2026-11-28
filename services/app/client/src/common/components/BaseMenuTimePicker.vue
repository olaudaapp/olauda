<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  formatTimeOfDay,
  minutesSinceMidnight,
} from '@/common/utils/timeOfDay';

/**
 * A menu row that picks a time of day in the browser's own time picker, in
 * minutes since midnight. Null while none is picked.
 */
const model = defineModel<number | null>({ required: true });

defineProps<{ label: string }>();

const input = ref<HTMLInputElement | null>(null);

const inputValue = computed(() =>
  model.value === null ? '' : formatTimeOfDay(model.value),
);

// Browsers without a picker for times (Firefox on desktop) throw or do
// nothing; focusing the field still lets the time be typed there.
function openPicker() {
  const el = input.value;
  if (!el) return;
  try {
    el.showPicker();
  } catch {
    el.focus();
  }
}

// A cleared time keeps the last one picked.
function onInput(event: Event) {
  const { value } = event.target as HTMLInputElement;
  if (value) model.value = minutesSinceMidnight(value);
}
</script>

<template>
  <div class="relative">
    <BaseMenuButton type="button" is-submenu @click="openPicker">
      {{ label }}
      <template v-if="model !== null" #value>{{ inputValue }}</template>
    </BaseMenuButton>
    <!-- Only the anchor of the picker, which opens below the row. -->
    <input
      ref="input"
      type="time"
      tabindex="-1"
      aria-hidden="true"
      :value="inputValue"
      class="absolute inset-0 size-full opacity-0 pointer-events-none [.dark_&]:scheme-dark"
      @input="onInput"
    />
  </div>
</template>
