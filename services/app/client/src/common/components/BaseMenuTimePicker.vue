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

// A touch opens the picker by itself, and only that way on iOS, which
// ignores showPicker() for times. A mouse only focuses the field.
function onInputClick(event: MouseEvent) {
  if ((event as PointerEvent).pointerType !== 'touch') openPicker();
}

// A cleared time keeps the last one picked.
function onInput(event: Event) {
  const { value } = event.target as HTMLInputElement;
  if (value) model.value = minutesSinceMidnight(value);
}
</script>

<template>
  <div class="group relative">
    <!-- The button stays for the keyboard and screen readers. -->
    <BaseMenuButton
      type="button"
      is-submenu
      class="group-hover:bg-ghost-hover"
      @click="openPicker"
    >
      {{ label }}
      <template v-if="model !== null" #value>{{ inputValue }}</template>
    </BaseMenuButton>
    <!-- Invisible over the row so a tap lands on it. text-base keeps iOS
         from zooming in on focus. -->
    <input
      ref="input"
      type="time"
      tabindex="-1"
      aria-hidden="true"
      :value="inputValue"
      class="absolute inset-0 size-full opacity-0 cursor-pointer text-base appearance-none [.dark_&]:scheme-dark"
      @click="onInputClick"
      @input="onInput"
      @change="onInput"
    />
  </div>
</template>
