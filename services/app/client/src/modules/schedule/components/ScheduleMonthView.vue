<script setup lang="ts">
import { computed } from 'vue';
import { useWindowScroll } from '@vueuse/core';
import ScheduleMonth from './ScheduleMonth.vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useHolidays } from '@/modules/schedule/composables/useHolidays';
import { useScheduleMonthLessons } from '@/modules/schedule/composables/useScheduleMonthLessons';
import type { MonthZoomStage } from '@/modules/schedule/composables/useScheduleMonthZoom';
import type { Schedule } from '@/modules/schedule/types';
import type { MonthRow } from '@/modules/schedule/utils/monthWeeks';
import { abWeekOfWeek, hasSchoolOn } from '@/modules/schedule/utils/timetables';
import type { OpenTaskCounts } from '@/modules/tasks/composables/useOpenTaskCounts';
import { yearsOfMonths } from '@/modules/schedule/utils/monthWeeks';

const props = defineProps<{
  /** The months rendered, in order; the page scrolls through them. */
  months: readonly number[];
  /** The weekdays any of the months have school on, one column each. */
  days: readonly number[];
  today: string;
  selectedDate?: string;
  /** The weekday heading a column, as the day picker captions it. */
  weekdayLabel: (day: number) => string;
  /** The member's regular schedule, undefined until it has loaded. */
  schedule: Schedule | undefined;
  /** A day's open tasks, undefined until they have loaded. */
  openTasksOn: (isoDate: string) => OpenTaskCounts | undefined;
  /** The zoom between a day and the months, while it runs. */
  stage: MonthZoomStage | null;
}>();

const emit = defineEmits<{
  (e: 'select', date: string, row: MonthRow): void;
}>();

// They only mark the days, so the months show without them while they load, or
// if they fail to.
const { holidays } = useHolidays(useGroupPageId(), () =>
  yearsOfMonths(props.months),
);
const hasLessonsOn = useScheduleMonthLessons(
  () => props.months,
  () => props.schedule,
);
const isSchoolDay = (date: string) =>
  !props.schedule || hasSchoolOn(props.schedule, date);
const abWeekStartingOn = (monday: string) =>
  props.schedule ? abWeekOfWeek(props.schedule, monday) : null;

const weekdays = computed(() =>
  props.days.map((day) => ({ day, label: props.weekdayLabel(day) })),
);

const { y: scrollY } = useWindowScroll();
const isScrolled = computed(() => scrollY.value > 0);
</script>

<template>
  <!-- Stays in the page even while its layer is lifted out of it, marking
       where the months rest once the zoom ends. Prepending months moves the
       window by hand, so the browser must not as well. -->
  <div
    class="@container relative [overflow-anchor:none] [--month-weekdays-height:--spacing(5)] [--month-sticky-top:calc(var(--header-height)+var(--month-weekdays-height))] [--month-heading-height:--spacing(11)]"
  >
    <!-- While zooming, the layer is fixed over the day, its parts moved by
         useScheduleMonthZoom: the curtains keep the day covered except
         between the parted months, and the clip leaves the space above the
         weekdays to the day. Overflow hidden keeps the layer a scroll
         container, so sticky month titles stay put while lifted. -->
    <div
      data-month-layer
      :class="
        stage
          ? 'fixed inset-y-0 -ml-4 w-[calc(100cqw+--spacing(8))] z-docked overflow-hidden'
          : undefined
      "
      :style="
        stage ? { clipPath: `inset(${stage.clipTop}px 0 0 0)` } : undefined
      "
    >
      <template v-if="stage">
        <div
          data-month-curtain="above"
          class="absolute inset-x-0 top-0 bg-canvas will-change-transform"
          :style="{ height: `${stage.aboveBottom}px` }"
        ></div>
        <div
          data-month-curtain="below"
          class="absolute inset-x-0 h-dvh bg-canvas will-change-transform"
          :style="{ top: `${stage.belowTop}px` }"
        ></div>
      </template>

      <!-- Where the day picker's captions are, so they carry over. Docked,
           its color reaches a little under the fixed header: Safari snaps the
           two layers to device pixels apart at fractional scroll positions,
           and the weeks' dividers showed through the seam between them. -->
      <div
        data-month-weekdays
        aria-hidden="true"
        class="top-(--header-height) z-docked grid h-(--month-weekdays-height) auto-cols-fr grid-flow-col bg-canvas px-4 pb-1"
        :class="
          stage
            ? 'absolute inset-x-0'
            : 'sticky -mx-4 shadow-[0_calc(-1*--spacing(0.5))_var(--color-canvas)]'
        "
      >
        <span
          v-for="{ day, label } in weekdays"
          :key="day"
          class="text-center type-caption font-medium"
        >
          {{ label }}
        </span>
      </div>

      <!-- Covers the space behind the sticky month title and fades past it,
           like the other sticky headers; sits below the titles and weekdays
           so they stay sharp over the scrolled weeks. -->
      <div
        v-show="stage ? stage.hasFade : isScrolled"
        data-month-fade
        aria-hidden="true"
        class="pointer-events-none top-(--month-sticky-top) z-1 h-0"
        :class="stage ? 'absolute inset-x-0' : 'sticky -mx-4'"
      >
        <BaseScrollFade
          class="inset-x-0 top-0 h-[calc(var(--month-heading-height)+--spacing(4))]"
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
          :days="days"
          :today="today"
          :selected-date="selectedDate"
          :holidays="holidays"
          :has-school-on="isSchoolDay"
          :has-lessons-on="hasLessonsOn"
          :ab-week-of="abWeekStartingOn"
          :open-tasks-on="openTasksOn"
          :stage="stage?.row.month === month ? stage : null"
          @select="(date, monday) => emit('select', date, { month, monday })"
        />
      </div>
    </div>
  </div>
</template>
