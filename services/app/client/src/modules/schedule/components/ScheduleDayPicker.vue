<script setup lang="ts">
import { useId } from 'vue';
import ScheduleDayCircle from './ScheduleDayCircle.vue';

export interface ScheduleDayOption {
  id: string;
  label: string;
  /** The weekday shown above the label. */
  caption?: string;
  isToday?: boolean;
}

defineProps<{
  items: ScheduleDayOption[];
  activeId: string;
}>();

const emit = defineEmits<{
  (e: 'change', id: string): void;
}>();

const groupName = useId();
</script>

<template>
  <div role="radiogroup" class="grid auto-cols-fr grid-flow-col select-none">
    <label
      v-for="item in items"
      :key="item.id"
      class="group flex cursor-pointer flex-col items-center gap-1"
    >
      <input
        type="radio"
        class="sr-only"
        :name="groupName"
        :value="item.id"
        :checked="item.id === activeId"
        :aria-current="item.isToday ? 'date' : undefined"
        @change="emit('change', item.id)"
      />
      <span v-if="item.caption" class="text-xs font-medium text-on-ghost-muted">
        {{ item.caption }}
      </span>
      <ScheduleDayCircle
        :label="item.label"
        :is-today="item.isToday"
        :is-filled="item.id === activeId"
      />
    </label>
  </div>
</template>
