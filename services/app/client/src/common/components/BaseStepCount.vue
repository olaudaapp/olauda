<script setup lang="ts">
import { useI18n } from 'vue-i18n';

defineProps<{
  /** The step on screen, counted from 1. */
  current: number;
  total: number;
}>();

const { t } = useI18n();
</script>

<!-- How far a setup got, beside its title: "3 of 4". -->
<template>
  <span class="shrink-0 text-base font-normal text-on-ghost-muted tabular-nums">
    <span class="sr-only">
      {{ t('common.step_of_total', { current, total }) }}
    </span>
    <BaseNumericText
      aria-hidden="true"
      :value="t('common.count_of_total', { current, total })"
    />
  </span>
</template>
