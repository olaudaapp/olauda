<script setup lang="ts">
import { Check } from '@lucide/vue';

withDefaults(
  defineProps<{
    checked?: boolean;
    ariaLabel?: string;
  }>(),
  {
    checked: false,
    ariaLabel: undefined,
  },
);

const emit = defineEmits<{
  change: [event: Event];
}>();

// Track pointer and keyboard presses separately: clicking a label while its
// hidden input already has focus blurs the input on mousedown, which must not
// clear an active pointer press.
const pressedBy = ref<'pointer' | 'key' | null>(null);

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  pressedBy.value = 'pointer';
}

function releasePointerPress() {
  if (pressedBy.value === 'pointer') {
    pressedBy.value = null;
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === ' ') {
    pressedBy.value = 'key';
  }
}

function onKeyUp(event: KeyboardEvent) {
  if (event.key === ' ' && pressedBy.value === 'key') {
    pressedBy.value = null;
  }
}

function onInputBlur() {
  if (pressedBy.value === 'key') {
    pressedBy.value = null;
  }
}

function handleChange(event: Event) {
  pressedBy.value = null;
  emit('change', event);
}
</script>

<template>
  <label
    class="group relative z-0 inline-flex cursor-pointer items-start select-none"
    :class="{
      'gap-3': $slots.default,
      'checkbox-checked': checked,
      'checkbox-pressed': pressedBy !== null,
    }"
    @pointerdown="onPointerDown"
    @pointerup="releasePointerPress"
    @pointercancel="releasePointerPress"
    @pointerleave="releasePointerPress"
  >
    <input
      type="checkbox"
      class="peer sr-only"
      :checked="checked"
      :aria-label="ariaLabel"
      @change="handleChange"
      @keydown="onKeyDown"
      @keyup="onKeyUp"
      @blur="onInputBlur"
    />
    <span
      class="checkbox-box touch-target relative inline-flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-on-ghost-muted bg-transparent group-hover:border-action peer-checked:border-action peer-focus-visible:shadow-focus-ring"
      aria-hidden="true"
    >
      <span
        class="absolute top-1/2 left-1/2 z-[-1] size-8 -translate-x-1/2 -translate-y-1/2 scale-50 rounded-full bg-transparent transition duration-150 ease-in-out group-hover:scale-100 group-hover:bg-ghost-hover"
      />
      <span
        class="checkbox-bg-clip absolute -inset-0.25 flex items-center justify-center rounded-full bg-action"
      >
        <Check class="check-animate size-3.5 text-on-action" :stroke-width="3" />
      </span>
    </span>
    <span v-if="$slots.default" class="min-w-0 flex-1 text-sm/5">
      <slot />
    </span>
  </label>
</template>
