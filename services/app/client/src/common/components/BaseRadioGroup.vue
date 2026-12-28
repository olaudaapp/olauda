<script lang="ts">
export interface RadioOption<T extends string = string> {
  value: T;
  label: string;
  /** What screen readers say in place of an abbreviated label. */
  fullLabel?: string;
}
</script>

<script setup lang="ts" generic="T extends string">
import { useId } from 'vue';
import { haptic } from '@/common/utils/haptics';

/**
 * Chooses one of a few short options, all of them in view. Tabs are for
 * switching between views, and a longer list takes a select.
 */
defineProps<{
  /** Null while nothing is chosen. */
  modelValue: T | null;
  options: readonly RadioOption<T>[];
  label: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: T] }>();

const groupName = useId();

function select(value: T) {
  emit('update:modelValue', value);
  haptic('selection');
}
</script>

<template>
  <fieldset class="flex flex-col w-full" :disabled="disabled">
    <legend class="block text-on-ghost-muted text-sm mb-1.5">
      {{ label }}
    </legend>
    <div class="@container">
      <div class="grid w-full auto-cols-fr grid-flow-col gap-1.5 @md:w-fit">
        <label
          v-for="option in options"
          :key="option.value"
          class="relative flex h-9 items-center justify-center rounded-full px-4 text-sm font-medium select-none transition-hover touch-target after:min-h-12 after:min-w-12 has-focus-visible:focus-outline @md:min-w-14"
          :class="[
            modelValue === option.value
              ? ['bg-action text-on-action', !disabled && 'cursor-default']
              : 'bg-ghost-hover text-on-ghost-muted',
            disabled
              ? 'cursor-not-allowed opacity-50'
              : modelValue !== option.value &&
                'cursor-pointer hover:text-on-ghost',
          ]"
        >
          <input
            type="radio"
            class="sr-only"
            :name="groupName"
            :value="option.value"
            :checked="modelValue === option.value"
            :aria-label="option.fullLabel"
            @change="select(option.value)"
          />
          <span :aria-hidden="!!option.fullLabel || undefined">{{
            option.label
          }}</span>
        </label>
      </div>
    </div>
  </fieldset>
</template>
