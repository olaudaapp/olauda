<script setup lang="ts">
import { computed } from 'vue';
import { clamp } from '@/common/utils/clamp';

const props = withDefaults(
  defineProps<{
    /** From 0 to 1. */
    value: number;
    tone?: 'action' | 'accent' | 'danger';
  }>(),
  { tone: 'action' },
);

const TONES = {
  action: 'bg-action',
  accent: 'bg-accent',
  danger: 'bg-danger',
} as const;

const offset = computed(() => `${(clamp(props.value, 0, 1) - 1) * 100}%`);
</script>

<!-- Only for the eye: whatever it stands beside says how far something got. -->
<template>
  <div
    class="h-2 w-full overflow-hidden rounded-full bg-ghost-border"
    aria-hidden="true"
  >
    <!-- Slid in from the left rather than widened, so it costs no layout. -->
    <div
      class="h-full rounded-full transition-transform duration-700 ease-settle"
      :class="TONES[tone]"
      :style="{ transform: `translateX(${offset})` }"
    />
  </div>
</template>
