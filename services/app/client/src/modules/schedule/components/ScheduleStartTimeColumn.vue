<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { ScheduleNowLabel, ScheduleRow } from '@/modules/schedule/types';

withDefaults(
  defineProps<{
    rows: ScheduleRow[];
    /** Rows left out keep their space but show no label. */
    labelledRows?: ReadonlySet<number>;
    nowLabel?: ScheduleNowLabel | null;
  }>(),
  {
    nowLabel: null,
  },
);

const emit = defineEmits<{
  (e: 'toggle-now-time'): void;
}>();

const { t } = useI18n();
</script>

<!--
  A row joined to the previous one reaches back over the grid's row gap and
  into the previous row, so its track shrinks and the cell spanning both rows
  ends up shorter than two separate lessons.
-->
<template>
  <div
    v-for="row in rows"
    :key="row.gridRow"
    class="flex flex-col justify-center items-center bg-transparent text-sm text-on-ghost-muted h-full whitespace-nowrap [grid-column:1]"
    :class="{
      'min-h-14.5': row.kind === 'lesson',
      '-mt-4': row.kind === 'lesson' && row.joinsPrevious,
      invisible: labelledRows && !labelledRows.has(row.gridRow),
    }"
    :style="{ gridRow: row.gridRow }"
  >
    <span v-if="row.kind === 'lesson'" class="font-bold text-lg text-on-ghost">
      {{ row.slot }}
    </span>
    <!-- The ring widens the pill without moving the label it takes over. -->
    <button
      v-if="row.gridRow === nowLabel?.gridRow && nowLabel.toggleable"
      type="button"
      :aria-label="t('schedule.actions.toggle_time_display')"
      class="rounded-full px-0.5 min-w-11 text-center text-xs tabular-nums ring-2 transition-colors duration-300 cursor-pointer outline-none focus-visible:shadow-focus-ring touch-target after:min-w-11 after:min-h-11"
      :class="
        nowLabel.text !== null
          ? 'bg-accent ring-accent text-on-accent font-semibold'
          : 'ring-accent/45 text-accent font-semibold'
      "
      @click="emit('toggle-now-time')"
    >
      {{ nowLabel.text ?? row.startTime }}
    </button>
    <span
      v-else
      class="rounded-full px-0.5 min-w-11 text-center text-xs tabular-nums ring-2 transition-colors duration-300"
      :class="
        row.gridRow === nowLabel?.gridRow && nowLabel.text !== null
          ? 'bg-accent ring-accent text-on-accent font-semibold'
          : 'ring-transparent'
      "
    >
      {{
        row.gridRow === nowLabel?.gridRow && nowLabel.text !== null
          ? nowLabel.text
          : row.startTime
      }}
    </span>
  </div>
</template>
