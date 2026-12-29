<script setup lang="ts">
import { watch } from 'vue';
import { haptic } from '@/common/utils/haptics';

const props = withDefaults(
  defineProps<{
    error?: string;
    /** Grow the fields into spare height, pushing the error to the bottom. */
    fill?: boolean;
  }>(),
  {
    error: '',
  },
);

// Forms clear the error as they submit, so a second refusal is felt as well.
watch(
  () => props.error,
  (error) => {
    if (error) haptic('error');
  },
);

defineSlots<{
  default(): unknown;
}>();
</script>

<template>
  <div class="flex flex-col">
    <div class="flex flex-col gap-4" :class="{ 'flex-1': fill }">
      <slot></slot>
    </div>

    <BaseFieldError :error="error" spacing="form" />
  </div>
</template>
