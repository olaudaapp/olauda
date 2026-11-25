<script setup lang="ts">
import { ref } from 'vue';
import { Check } from '@lucide/vue';
import { haptic } from '@/common/utils/haptics';

withDefaults(
  defineProps<{
    modelValue?: boolean;
    checked?: boolean;
    size?: 'md' | 'lg';
  }>(),
  {
    modelValue: false,
    checked: false,
    size: 'md',
  },
);

const sizeClasses = {
  md: {
    box: 'size-4.5 border-2',
    fill: '-inset-0.25',
    hover: 'size-8.5',
    check: 'size-3',
    checkStroke: 3.5,
  },
  lg: {
    box: 'size-6 border-3',
    fill: '-inset-0.5',
    hover: 'size-10',
    check: 'size-4',
    checkStroke: 3,
  },
} as const;

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'change', event: Event): void;
}>();

const isPressed = ref(false);

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  if ((event.target as HTMLElement).closest('a')) return;
  isPressed.value = true;
}

function releasePress() {
  isPressed.value = false;
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === ' ') {
    isPressed.value = true;
  }
}

function onKeyUp(event: KeyboardEvent) {
  if (event.key === ' ') {
    isPressed.value = false;
  }
}

function handleChange(event: Event) {
  isPressed.value = false;
  const target = event.target as HTMLInputElement;
  haptic(target.checked ? 'toggleOn' : 'toggleOff');
  emit('update:modelValue', target.checked);
  emit('change', event);
}

function handleLabelClick(event: MouseEvent) {
  const target = event.target as HTMLElement;
  if (target.closest('a')) {
    event.stopPropagation();
  }
}
</script>

<template>
  <label
    class="group inline-flex items-start gap-2 cursor-pointer select-none relative z-0"
    :class="{
      'checkbox-checked': modelValue || checked,
      'checkbox-pressed': isPressed,
    }"
    @pointerdown="onPointerDown"
    @pointerup="releasePress"
    @pointercancel="releasePress"
    @pointerleave="releasePress"
  >
    <input
      type="checkbox"
      class="peer sr-only"
      :checked="modelValue || checked"
      @change="handleChange"
      @keydown="onKeyDown"
      @keyup="onKeyUp"
      @blur="releasePress"
    />
    <span
      class="checkbox-box relative shrink-0 touch-target after:min-w-12 after:min-h-12 rounded-full border-on-ghost-muted inline-flex items-center justify-center bg-transparent group-hover:border-action peer-checked:border-action peer-focus-visible:shadow-focus-ring"
      :class="sizeClasses[size].box"
      aria-hidden="true"
    >
      <span
        class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-transparent scale-50 group-hover:bg-ghost-hover group-hover:scale-100 transition duration-150 ease-in-out z-[-1]"
        :class="sizeClasses[size].hover"
      ></span>
      <span
        class="absolute rounded-full bg-action flex items-center justify-center checkbox-bg-clip"
        :class="sizeClasses[size].fill"
      >
        <Check
          class="text-on-action check-animate"
          :class="sizeClasses[size].check"
          :stroke-width="sizeClasses[size].checkStroke"
        />
      </span>
    </span>
    <span
      v-if="$slots.default"
      class="text-sm/[18px] flex-1"
      @click="handleLabelClick"
    >
      <slot></slot>
    </span>
  </label>
</template>
