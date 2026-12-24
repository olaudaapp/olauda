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
      class="inline-flex h-6 w-14 shrink-0 rounded-full border-2 border-transparent transition-colors duration-150 ease-in-out group-focus-visible:shadow-focus-ring"
      :class="model ? 'bg-accent' : 'bg-ghost'"
      aria-hidden="true"
    >
      <span
        class="relative h-5 w-8 transition-transform duration-150 ease-in-out"
        :class="model ? 'translate-x-5' : 'translate-x-0'"
      >
        <span
          class="absolute top-1/2 left-1/2 h-8 w-11 -translate-x-1/2 -translate-y-1/2 scale-70 rounded-full bg-[oklch(0.8_0_0/40%)] opacity-0 transition duration-150 ease-in-out group-hover:scale-100 group-hover:opacity-100"
        ></span>
        <span
          class="absolute inset-0 rounded-full bg-white transition-transform duration-200 ease-in-out group-active:scale-80"
        ></span>
      </span>
    </span>
  </button>
</template>
