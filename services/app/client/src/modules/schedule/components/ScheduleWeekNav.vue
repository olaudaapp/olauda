<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { ChevronLeft, ChevronRight } from '@lucide/vue';

defineProps<{
  /** The month(s) the shown week falls in, split so the year can be styled apart. */
  label: Intl.DateTimeRangeFormatPart[];
}>();

const emit = defineEmits<{
  (e: 'shift', weeks: -1 | 1): void;
  (e: 'months'): void;
}>();

const { t } = useI18n();
</script>

<template>
  <div class="flex items-center justify-between gap-2">
    <BaseButton
      :icon="ChevronLeft"
      :aria-label="t('schedule.actions.previous_week')"
      @click="emit('shift', -1)"
    />

    <BaseButton
      variant="ghost"
      :aria-label="t('schedule.actions.show_months')"
      @click="emit('months')"
    >
      <span
        class="text-base text-on-ghost whitespace-normal"
        aria-live="polite"
      >
        <span
          v-for="(part, index) in label"
          :key="index"
          :class="part.type === 'year' ? 'font-normal' : 'font-bold'"
          >{{ part.value }}</span
        >
      </span>
    </BaseButton>
    <BaseButton
      :icon="ChevronRight"
      :aria-label="t('schedule.actions.next_week')"
      @click="emit('shift', 1)"
    />
  </div>
</template>
