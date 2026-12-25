<script setup lang="ts">
import { haptic } from '@/common/utils/haptics';

/** A full-width form row that is itself the switch, labelled on the left. */
const model = defineModel<boolean>({ required: true });

defineProps<{
  label: string;
}>();

function toggle() {
  model.value = !model.value;
  haptic();
}
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="model"
    class="group relative flex w-full cursor-pointer items-center justify-between gap-4 text-left outline-none touch-target after:min-h-12"
    @click="toggle"
  >
    <span class="text-base font-medium">{{ label }}</span>
    <span
      class="inline-flex h-6 w-14 shrink-0 rounded-full border-2 border-transparent transition-colors duration-150 ease-in-out group-focus-visible:focus-outline"
      :class="model ? 'bg-accent' : 'bg-ghost'"
      aria-hidden="true"
    >
      <span
        class="relative h-5 w-8 transition-transform duration-150 ease-in-out"
        :class="model ? 'translate-x-5' : 'translate-x-0'"
      >
        <span
          class="absolute inset-0 rounded-full bg-white transition-transform duration-200 ease-in-out group-active:scale-80"
        ></span>
      </span>
    </span>
  </button>
</template>
