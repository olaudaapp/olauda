<script setup lang="ts">
import { ref } from 'vue';
import {
  useFieldDescription,
  useFieldInvalid,
} from '@/common/composables/useFormField';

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
const describedBy = useFieldDescription(() => props.id);
const inputRef = ref<HTMLInputElement | HTMLTextAreaElement | null>(null);

const baseClasses =
  'min-h-10 w-full px-3 py-2 text-base/5 text-on-ghost outline-none field-surface placeholder:text-on-ghost-subtle focus:field-focused';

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
    class="resize-y block!"
    :class="baseClasses"
    :aria-required="props.required"
    :aria-invalid="isInvalid"
    :aria-describedby="describedBy"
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
      :aria-describedby="describedBy"
      v-bind="$attrs"
    />
  </div>
</template>
