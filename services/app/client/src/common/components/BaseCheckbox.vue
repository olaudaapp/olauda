<script setup lang="ts">
import { ref } from 'vue';
import { Check } from 'lucide-original';
import { haptic } from '@/common/utils/haptics';
import { useFieldInvalid } from '@/common/composables/useFormField';

// `class` places the checkbox; everything else, such as an `aria-label` for
// one without text beside it, belongs to the input people operate.
defineOptions({ inheritAttrs: false });

withDefaults(
  defineProps<{
    modelValue?: boolean;
    checked?: boolean;
    size?: 'md' | 'lg';
  }>(),
  {
    size: 'md',
  },
);

const sizeClasses = {
  md: {
    box: 'size-5 border-2',
    fill: '-inset-0.25',
    check: 'size-3.5',
    checkStroke: 3,
  },
  lg: {
    box: 'size-6 border-3',
    fill: '-inset-0.5',
    check: 'size-4',
    checkStroke: 3,
  },
} as const;

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'change', event: Event): void;
}>();

const isInvalid = useFieldInvalid();

// Track pointer and keyboard presses separately: clicking a label while its
// hidden input already has focus blurs the input on mousedown, which must not
// clear an active pointer press.
const pressedBy = ref<'pointer' | 'key' | null>(null);

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0) return;
  if ((event.target as Element).closest('a')) return;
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
    :class="[
      $attrs.class,
      {
        'checkbox-checked': modelValue || checked,
        'checkbox-pressed': pressedBy !== null,
      },
    ]"
    @pointerdown="onPointerDown"
    @pointerup="releasePointerPress"
    @pointercancel="releasePointerPress"
    @pointerleave="releasePointerPress"
  >
    <input
      type="checkbox"
      :aria-invalid="isInvalid"
      v-bind="{ ...$attrs, class: undefined }"
      class="peer sr-only"
      :checked="modelValue || checked"
      @change="handleChange"
      @keydown="onKeyDown"
      @keyup="onKeyUp"
      @blur="onInputBlur"
    />
    <span
      class="checkbox-box relative shrink-0 touch-target after:min-w-12 after:min-h-12 rounded-full border-on-ghost-muted inline-flex items-center justify-center bg-transparent group-hover:border-action peer-checked:border-action peer-focus-visible:focus-outline"
      :class="sizeClasses[size].box"
      aria-hidden="true"
    >
      <span
        class="absolute rounded-full bg-action forced-colors:bg-[Highlight] flex items-center justify-center checkbox-bg-clip"
        :class="sizeClasses[size].fill"
      >
        <Check
          class="text-on-action forced-colors:text-[HighlightText] check-animate"
          :class="sizeClasses[size].check"
          :stroke-width="sizeClasses[size].checkStroke"
        />
      </span>
    </span>
    <span
      v-if="$slots.default"
      class="text-sm/5 flex-1"
      @click="handleLabelClick"
    >
      <slot></slot>
    </span>
  </label>
</template>
