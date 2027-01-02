<script lang="ts">
export interface DescribedOption<T extends string = string> {
  value: T;
  label: string;
  /** What the option comes to, such as a date, beside its label. */
  hint?: string;
  description: string;
}
</script>

<script setup lang="ts" generic="T extends string">
import { useId } from 'vue';
import { CheckIcon } from '@/common/icons';
import { haptic } from '@/common/utils/haptics';

/**
 * Chooses one of a few options it takes a sentence each to tell apart. Short
 * ones take a BaseRadioGroup.
 */
defineProps<{
  modelValue: T;
  options: readonly DescribedOption<T>[];
  /** What is chosen, for screen readers. */
  label: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [value: T] }>();

const groupName = useId();

function select(value: T) {
  emit('update:modelValue', value);
  haptic('selection');
}
</script>

<template>
  <fieldset class="flex flex-col">
    <legend class="sr-only">{{ label }}</legend>
    <label
      v-for="option in options"
      :key="option.value"
      class="flex cursor-pointer items-center gap-4 rounded-xl py-2.5 has-focus-visible:focus-outline"
    >
      <input
        type="radio"
        class="peer sr-only"
        :name="groupName"
        :value="option.value"
        :checked="option.value === modelValue"
        @change="select(option.value)"
      />
      <span class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span class="flex flex-wrap items-baseline gap-x-2">
          <span class="type-item">{{ option.label }}</span>
          <span v-if="option.hint" class="type-secondary">
            {{ option.hint }}
          </span>
        </span>
        <span class="type-secondary">{{ option.description }}</span>
      </span>
      <CheckIcon
        :size="20"
        class="shrink-0 text-on-ghost opacity-0 transition-opacity duration-focus peer-checked:opacity-100"
        aria-hidden="true"
      />
    </label>
  </fieldset>
</template>
