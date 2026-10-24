<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { ArrowUp } from '@lucide/vue';

defineProps<{
  value: number;
  /** How many were added over the last 7 days. */
  increase: number;
}>();

const { t } = useI18n();
</script>

<template>
  <div class="flex flex-wrap items-start gap-2">
    <div class="text-3xl font-bold leading-none tabular-nums">
      {{ value }}
    </div>
    <div class="flex items-center text-base/5">
      <ArrowUp
        :class="increase > 0 ? 'text-success' : 'text-on-ghost-muted'"
        :size="20"
      />
      <span class="font-bold ml-0.5">{{ increase }}</span>
      <span class="text-on-ghost-muted ml-1">{{
        t('admin.overview.stats.last_week')
      }}</span>
    </div>
  </div>
</template>
