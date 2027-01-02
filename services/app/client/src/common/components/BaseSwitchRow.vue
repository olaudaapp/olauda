<script setup lang="ts">
import { haptic } from '@/common/utils/haptics';

/** A full-width form row that is itself the switch, labelled on the left. */
const model = defineModel<boolean>({ required: true });

defineProps<{
  label: string;
  /** Takes only the room it needs, for a row it shares with buttons. */
  inline?: boolean;
}>();

function toggle() {
  model.value = !model.value;
  haptic(model.value ? 'toggleOn' : 'toggleOff');
}
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="model"
    class="relative group flex items-center h-10 touch-target"
    :class="inline ? 'gap-3' : 'justify-between w-full'"
    @click="toggle"
  >
    <span class="text-base font-normal">{{ label }}</span>
    <BaseToggle :model-value="model" decorative />
  </button>
</template>
