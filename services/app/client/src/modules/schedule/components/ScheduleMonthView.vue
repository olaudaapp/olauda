<script setup lang="ts">
import { computed } from 'vue';
import { useWindowScroll } from '@vueuse/core';
import ScheduleMonth from './ScheduleMonth.vue';
import { useScheduleMonthHolidays } from '@/modules/schedule/composables/useScheduleMonthHolidays';
import type { MonthZoomStage } from '@/modules/schedule/composables/useScheduleMonthZoom';
import type { MonthRow } from '@/modules/schedule/utils/monthWeeks';
import type { OpenTaskCounts } from '@/modules/tasks/composables/useOpenTaskCounts';

const props = defineProps<{
  /** The months rendered, in order; the page scrolls through them. */
  months: readonly number[];
  days: readonly number[];
  today: string;
  /** The weekday heading a column, as the day picker captions it. */
  weekdayLabel: (day: number) => string;
  /** A day's open tasks, undefined until they have loaded. */
  openTasksOn: (isoDate: string) => OpenTaskCounts | undefined;
  /** The zoom between a day and the months, while it runs. */
  stage: MonthZoomStage | null;
}>();

const emit = defineEmits<{
  (e: 'select', date: string, row: MonthRow): void;
}>();

const holidays = useScheduleMonthHolidays(() => props.months);

const { y: scrollY } = useWindowScroll();
const isScrolled = computed(() => scrollY.value > 0);
</script>

<template>
  <!-- Stays in the page even while its layer is lifted out of it, marking
       where the months rest once the zoom ends. Prepending months moves the
       window by hand, so the browser must not as well. -->
  <div class="relative [overflow-anchor:none]">
    <!-- While zooming, the layer is fixed over the day, its parts moved by
         useScheduleMonthZoom: the curtains keep the day covered except
         between the parted months, and the clip leaves the space above the
         weekdays to the day. -->
    <div
      data-month-layer
      :class="stage ? 'fixed inset-0 z-(--z-docked) touch-none' : 'contents'"
    >
      <template v-if="stage">
        <div
          data-month-curtain="above"
          class="absolute inset-x-0 top-0 bg-canvas"
          :style="{ height: `${stage.splitAt}px` }"
        ></div>
        <div
          data-month-curtain="below"
          class="absolute inset-x-0 h-dvh bg-canvas"
          :style="{ top: `${stage.splitAt}px` }"
        ></div>
      </template>

      <!-- Where the day picker's captions are, so they carry over. -->
      <div
        data-month-weekdays
        aria-hidden="true"
        class="top-(--header-height) z-(--z-docked) grid grid-cols-5 bg-canvas px-4 pb-1"
        :class="stage ? 'absolute inset-x-0' : 'sticky -mx-4'"
      >
        <span
          v-for="day in days"
          :key="day"
          class="text-center text-xs font-medium text-on-ghost-muted"
        >
          {{ weekdayLabel(day) }}
        </span>
        <BaseScrollFade
          v-show="stage || isScrolled"
          data-month-fade
          class="inset-x-0 top-full h-4"
        />
      </div>

      <div
        data-month-list
        :class="{ 'absolute inset-x-0 px-4': stage }"
        :style="stage ? { top: `${stage.listTop}px` } : undefined"
      >
        <ScheduleMonth
          v-for="month in months"
          :key="month"
          :month="month"
          :today="today"
          :holidays="holidays"
          :open-tasks-on="openTasksOn"
          :stage="stage?.row.month === month ? stage : null"
          @select="(date, monday) => emit('select', date, { month, monday })"
        />
      </div>
    </div>
  </div>
</template>
