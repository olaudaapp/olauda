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
    <span
      class="text-xs tabular-nums transition-colors duration-300"
      :class="isNow ? 'text-accent font-medium' : 'text-on-ghost-muted'"
    >
      {{ detail }}
    </span>
  </div>
</template>
