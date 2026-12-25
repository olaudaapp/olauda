<script setup lang="ts">
import { ref } from 'vue';
import { useFieldInvalid } from '@/common/composables/useFormField';

const props = withDefaults(
  defineProps<{
    id: string;
    as?: 'input' | 'textarea';
    required?: boolean;
    type?: string;
  }>(),
  {
    as: 'input',
    required: false,
    type: 'text',
  },
);

defineOptions({
  inheritAttrs: false,
});

const model = defineModel<string | number | null>();
const isInvalid = useFieldInvalid(() => props.id);
const inputRef = ref<HTMLInputElement | HTMLTextAreaElement | null>(null);

const baseClasses =
  'relative w-full px-3 py-2 min-h-10 touch-target after:min-w-12 after:min-h-12 rounded-lg bg-surface text-on-ghost border border-ghost-border text-base/5 outline-none shadow-input transition-focus focus:border-focus focus:shadow-focus-ring placeholder:text-on-ghost-subtle';

defineExpose({
  focus: () => inputRef.value?.focus(),
  blur: () => inputRef.value?.blur(),
  select: () => inputRef.value?.select(),
});
</script>

<template>
  <textarea
    v-if="props.as === 'textarea'"
    :id="props.id"
    ref="inputRef"
    v-model="model"
    class="resize-vertical block!"
    :class="baseClasses"
    :aria-required="props.required"
    :aria-invalid="isInvalid"
    v-bind="$attrs"
  ></textarea>

  <div v-else class="relative w-full flex items-center">
    <input
      :id="props.id"
      ref="inputRef"
      v-model="model"
      :type="props.type"
      :class="baseClasses"
      :aria-required="props.required"
      :aria-invalid="isInvalid"
      v-bind="$attrs"
    />
  </div>
</template>
