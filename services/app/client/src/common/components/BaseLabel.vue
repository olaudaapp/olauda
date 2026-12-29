<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  for: string;
  required?: boolean;
}>();

// A button that shows its value, such as a select, would lose that value to a
// plain label. With an id on the label it can take its name from both.
const labelId = computed(() => `${props.for}-label`);
</script>

<template>
  <label :id="labelId" class="mb-1.5 block type-secondary" :for="props.for">
    <slot />

    <span v-if="props.required" class="text-danger ml-1" aria-hidden="true"
      >*</span
    >
  </label>
</template>
