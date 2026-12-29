<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { RotateCw } from '@lucide/vue';

defineProps<{
  /** How much the list holds, once that is known. */
  count?: string;
}>();
const emit = defineEmits<{ refresh: [] }>();

const { t } = useI18n();
</script>

<template>
  <div class="flex items-center justify-between gap-3">
    <span class="type-secondary tabular-nums" aria-live="polite">{{
      count
    }}</span>
    <BaseButton
      variant="ghost"
      size="sm"
      :icon="RotateCw"
      @click="emit('refresh')"
    >
      {{ t('common.actions.refresh') }}
    </BaseButton>
  </div>
</template>
