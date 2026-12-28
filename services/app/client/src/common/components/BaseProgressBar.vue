<script setup lang="ts">
import { computed } from 'vue';

const props = defineProps<{
  /** From 0 to 1. */
  value: number;
}>();

const offset = computed(() => `${(props.value - 1) * 100}%`);
</script>

<!-- Only for the eye: whatever it stands beside says how far something got. -->
<template>
  <div
    class="h-2 w-full overflow-hidden rounded-full bg-ghost-border"
    aria-hidden="true"
  >
    <!-- Slid in from the left rather than widened, so it costs no layout. -->
    <div
      class="h-full rounded-full bg-action transition-transform duration-700 ease-(--ease-settle) motion-reduce:transition-none"
      :style="{ transform: `translateX(${offset})` }"
    />
  </div>
</template>
