<script setup lang="ts">
import { useId } from 'vue';

/** A setting a new group starts out with, turned on or off. */
defineProps<{
  label: string;
  description: string;
  disabled?: boolean;
}>();

const isOn = defineModel<boolean>({ required: true });

const descriptionId = useId();
</script>

<template>
  <div class="flex flex-col">
    <BaseSwitchRow
      v-model="isOn"
      :label="label"
      :disabled="disabled"
      :aria-describedby="descriptionId"
    />
    <p :id="descriptionId" class="type-secondary">{{ description }}</p>
  </div>
</template>
