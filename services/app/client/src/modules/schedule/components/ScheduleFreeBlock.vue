<script setup lang="ts">
import { useI18n } from 'vue-i18n';

withDefaults(
  defineProps<{
    gridColumn: number;
    firstRow: number;
    lastRow: number;
    detail: string;
    /** Where now is, so it carries on from the now marker's label. */
    isNow?: boolean;
  }>(),
  {
    isNow: false,
  },
);

const emit = defineEmits<{
  (e: 'toggle-time'): void;
}>();

const { t } = useI18n();
</script>

<template>
  <div
    class="flex flex-col items-center justify-center text-center text-on-ghost"
    :style="{
      gridColumn,
      gridRow: `${firstRow} / ${lastRow + 1}`,
    }"
  >
    <span class="text-base font-bold">{{ t('schedule.free') }}</span>
    <button
      v-if="isNow"
      type="button"
      :aria-label="t('schedule.actions.toggle_time_display')"
      class="rounded-md px-1.5 py-0.5 text-xs tabular-nums text-accent font-medium transition-colors duration-300 cursor-pointer outline-none focus-visible:shadow-focus-ring touch-target after:min-w-11 after:min-h-11"
      @click="emit('toggle-time')"
    >
      {{ detail }}
    </button>
    <span
      v-else
      class="text-xs tabular-nums text-on-ghost-muted transition-colors duration-300"
    >
      {{ detail }}
    </span>
  </div>
</template>
