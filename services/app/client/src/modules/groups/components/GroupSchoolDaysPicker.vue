<script setup lang="ts">
import { haptic } from '@/common/utils/haptics';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { WEEKDAYS } from '@/modules/schedule/utils/weekday';

/** The weekdays with school, each turned on and off by itself. */
const schoolDays = defineModel<readonly number[]>({ required: true });

const props = withDefaults(
  defineProps<{
    label: string;
    /** Days that cannot be turned off, since they have lessons. */
    kept?: readonly number[];
    disabled?: boolean;
  }>(),
  { kept: () => [], disabled: false },
);

const { formatDayName, formatDayInitials } = useScheduleDisplay();

const isOn = (day: number) => schoolDays.value.includes(day);

/** A group has school on one day at least. */
const isFixed = (day: number) =>
  props.disabled ||
  (isOn(day) && (schoolDays.value.length === 1 || props.kept.includes(day)));

function toggle(day: number) {
  haptic(isOn(day) ? 'toggleOff' : 'toggleOn');
  schoolDays.value = WEEKDAYS.filter((other) =>
    other === day ? !isOn(day) : isOn(other),
  );
}
</script>

<template>
  <div
    role="group"
    :aria-label="label"
    class="flex max-w-88 justify-between select-none"
  >
    <button
      v-for="day in WEEKDAYS"
      :key="day"
      type="button"
      role="switch"
      :aria-checked="isOn(day)"
      :aria-label="formatDayName(day)"
      :disabled="isFixed(day)"
      class="size-10 rounded-full text-base font-medium cursor-pointer transition-[background-color,color,scale] duration-(--duration-hover) ease-(--ease-hover) press:scale-90 disabled:cursor-default"
      :class="[
        isOn(day)
          ? 'bg-action text-on-action'
          : 'bg-ghost-hover text-on-ghost-muted hover:text-on-ghost',
        { 'opacity-50': disabled },
      ]"
      @click="toggle(day)"
    >
      {{ formatDayInitials(day) }}
    </button>
  </div>
</template>
