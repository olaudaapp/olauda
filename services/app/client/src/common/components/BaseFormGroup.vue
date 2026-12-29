<script setup lang="ts">
import { computed } from 'vue';
import { provideFormField } from '@/common/composables/useFormField';

const props = defineProps<{
  /** The control's own id, which ties the label, the hint and the error to it. */
  id: string;
  label?: string;
  required?: boolean;
  /** What the control expects, under it. */
  hint?: string;
  error?: string;
}>();

defineSlots<{
  default(): unknown;
}>();

const errorId = computed(() => `${props.id}-error`);
const hintId = computed(() => `${props.id}-hint`);

provideFormField(() => ({
  id: props.id,
  hasError: !!props.error,
  describedBy:
    [props.hint && hintId.value, props.error && errorId.value]
      .filter(Boolean)
      .join(' ') || undefined,
}));
</script>

<template>
  <div class="flex w-full flex-col" :data-invalid="error ? '' : undefined">
    <div>
      <BaseLabel v-if="label" :for="id" :required="required">{{
        label
      }}</BaseLabel>
      <slot></slot>
      <p v-if="hint" :id="hintId" class="mt-1.5 type-caption">{{ hint }}</p>
    </div>

    <BaseFieldError :id="errorId" :error="error" spacing="field" />
  </div>
</template>
