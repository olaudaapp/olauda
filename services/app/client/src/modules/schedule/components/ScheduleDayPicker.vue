<script setup lang="ts">
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';
import ScheduleDayCircle from './ScheduleDayCircle.vue';

export interface ScheduleDayOption {
  id: string;
  label: string;
  /** Accessible name when the visible label alone leaves out the weekday. */
  ariaLabel?: string;
  isToday?: boolean;
}

defineProps<{
  items: ScheduleDayOption[];
  activeId: string;
}>();

const emit = defineEmits<{
  (e: 'change', id: string): void;
}>();

const { t } = useI18n();
const groupName = useId();
</script>

<template>
  <div
    role="radiogroup"
    :aria-label="t('schedule.changes.fields.day')"
    class="grid auto-cols-fr grid-flow-col select-none"
  >
    <label
      v-for="item in items"
      :key="item.id"
      class="group flex cursor-pointer justify-center"
    >
      <input
        type="radio"
        class="sr-only"
        :name="groupName"
        :value="item.id"
        :checked="item.id === activeId"
        :aria-label="item.ariaLabel"
        :aria-current="item.isToday ? 'date' : undefined"
        @change="emit('change', item.id)"
      />
      <!-- Keeps its layer after the press animation: on displays scaled by a
           fraction, dropping it redraws the number a pixel higher. -->
      <ScheduleDayCircle
        class="will-change-transform"
        :label="item.label"
        :is-today="item.isToday"
        :is-filled="item.id === activeId"
      />
    </label>
  </div>
</template>
