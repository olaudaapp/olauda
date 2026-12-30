<script setup lang="ts">
import { computed } from 'vue';
import { useWindowScroll } from '@vueuse/core';
import type {
  ScheduleLayout,
  ScheduleNowLabel,
} from '@/modules/schedule/types';
import type { SchedulePager } from '@/modules/schedule/composables/useSchedulePager';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import {
  onlyWeek,
  type SchoolDaysOf,
} from '@/modules/schedule/utils/schedulePages';

import ScheduleDayTrack from './ScheduleDayTrack.vue';
import ScheduleStartTimeColumn from './ScheduleStartTimeColumn.vue';
import ScheduleDayHeader from './ScheduleDayHeader.vue';

const props = withDefaults(
  defineProps<{
    pager: SchedulePager;
    /** Shows one day at a time, where the week has no room (`useWeekFit`). */
    singleDay?: boolean;
    /** The weekdays a weekly template shows; the group's school days by default. */
    days?: readonly number[];
    /** The school days of each week where the grid pages through dates instead. */
    schoolDaysOf?: SchoolDaysOf;
    /** The shown week side by side, sharing its rows. */
    layout: ScheduleLayout;
    /** A day on its own, as a phone shows it; the week's rows by default. */
    dayLayout?: (day: number, week: number) => ScheduleLayout;
    /** The rows a phone labels for a day; every row by default. */
    labelledRows?: (
      day: number,
      week: number,
    ) => ReadonlySet<number> | undefined;
    /**
     * Whether one cell fills a day whole, so a phone leaves out its times and
     * stretches it down to the bottom of the screen.
     */
    hidesTimes?: (day: number, week: number) => boolean;
    /** The time label a phone shows the time it is on instead, if any. */
    nowLabel?: (day: number, week: number) => ScheduleNowLabel | null;
    /** A template for every week carries no date, so the short weekday by default. */
    tabLabel?: (day: number, week: number) => string;
    /** Weekday heading above each column of dates; stays put while weeks slide. */
    tabCaption?: (day: number) => string;
    /** The heading above a phone's single day; the weekday by default. */
    dayHeading?: (day: number, week: number) => string;
    /** The labels side by side below a phone's day heading; none by default. */
    daySubheading?: (day: number, week: number) => readonly string[];
    currentPage?: number | null;
    clickableDays?: boolean;
    /** Lets a time be selected, where the times themselves can be edited. */
    clickableTimes?: boolean;
    bleedClass?: string;
    bottomBleedClass?: string;
    /** Keeps the day picker and a single day's heading visible while it scrolls. */
    stickyHeader?: boolean;
    /**
     * Single days the schedule has nothing for at all: they hide their period
     * slots and render the `#empty` slot across their body instead.
     */
    empty?: (day: number, week: number) => boolean;
  }>(),
  {
    currentPage: null,
  },
);

const emit = defineEmits<{
  (e: 'select-day', day: number, event: MouseEvent): void;
  (e: 'select-time'): void;
  (e: 'toggle-now-time'): void;
}>();

defineSlots<{
  /** A day's cells, placed in its column on the given layout. */
  default(slotProps: {
    day: number;
    week: number;
    column: number;
    layout: ScheduleLayout;
  }): unknown;
  /** Above the times. */
  corner?(): unknown;
  /** Shown across the body of a day that `empty` holds. */
  empty?(): unknown;
  /** Beside the labels below a phone's day heading, where the day leads to. */
  'day-link'?(slotProps: { day: number; week: number }): unknown;
}>();

const { days: groupDays, formatDayName } = useScheduleDisplay();
const shownDays = computed(() => props.days ?? groupDays.value);
const pagedDaysOf = computed(
  () => props.schoolDaysOf ?? onlyWeek(shownDays.value),
);
const { y: scrollY } = useWindowScroll();
const isScrolled = computed(() => scrollY.value > 0);

const isEmpty = (day: number, week: number) =>
  props.empty?.(day, week) ?? false;

/**
 * The times, then a column per day (`fitsWeek` knows these measures), which a
 * week of only a day or two does not stretch across the page.
 */
const weekGridStyle = computed(() => [
  {
    gridTemplateColumns: `2.5rem repeat(${shownDays.value.length}, minmax(0, 20rem))`,
  },
  props.layout.gridStyle,
]);

const tabLabelOf = (day: number, week: number) =>
  props.tabLabel?.(day, week) ?? formatDayName(day, 'short');

/** A day one cell fills whole takes the screen, all of it in that cell. */
const dayPanelOf = (day: number, week: number) => {
  const layout = props.dayLayout?.(day, week) ?? props.layout;
  const fillsScreen =
    isEmpty(day, week) || (props.hidesTimes?.(day, week) ?? false);
  return {
    layout,
    gridStyle: fillsScreen
      ? [layout.gridStyle, { gridTemplateRows: 'auto 1fr' }]
      : layout.gridStyle,
    fillsScreen,
  };
};

function onDayClick(day: number, event: MouseEvent) {
  if (props.clickableDays) emit('select-day', day, event);
}
</script>

<template>
  <ScheduleDayTrack
    v-if="singleDay"
    :pager="pager"
    :school-days-of="pagedDaysOf"
    :spans-weeks="!!schoolDaysOf"
    :tab-label="tabLabelOf"
    :tab-caption="tabCaption"
    :tab-aria-label="dayHeading"
    :panel-of="dayPanelOf"
    :current-page="currentPage"
    :bleed-class="bleedClass"
    :bottom-bleed-class="bottomBleedClass"
    :sticky="stickyHeader"
  >
    <template #default="{ day, week, page, panel }">
      <ScheduleStartTimeColumn
        v-if="!isEmpty(day, week) && !hidesTimes?.(day, week)"
        :rows="panel.layout.rows"
        :labelled-rows="labelledRows?.(day, week)"
        :now-label="nowLabel?.(day, week)"
        :clickable="clickableTimes"
        @toggle-now-time="emit('toggle-now-time')"
        @select="emit('select-time')"
      />

      <!-- Over the heading, which reaches across the times. -->
      <div
        v-if="$slots.corner"
        class="relative top-1 z-1 flex items-center justify-center [grid-column:1] [grid-row:1]"
      >
        <slot name="corner" />
      </div>

      <ScheduleDayHeader
        :key="page"
        :class="{
          'sticky top-(--schedule-sticky-top) z-docked': stickyHeader,
          'bg-canvas': stickyHeader && !isScrolled,
        }"
        :grid-column="2"
        standalone
        :label="dayHeading?.(day, week) ?? formatDayName(day)"
        :sublines="daySubheading?.(day, week)"
        :is-clickable="clickableDays"
        @click.stop="onDayClick(day, $event)"
      >
        <!-- Canvas from the top of the screen down to the picker, then a
             fade past the heading. It slides with its day,
             reaching through the page's gutters to meet the next day's. Only
             shown once scrolled, sparing the backdrop filters. -->
        <template v-if="stickyHeader" #backdrop>
          <div
            v-show="isScrolled"
            class="absolute -z-10 -inset-x-4 -top-(--schedule-view-top) bottom-full bg-canvas"
          ></div>
          <BaseScrollFade
            v-show="isScrolled"
            class="top-0 -inset-x-4 -bottom-4"
          />
        </template>
        <template v-if="$slots['day-link']" #link>
          <slot name="day-link" :day="day" :week="week" />
        </template>
      </ScheduleDayHeader>

      <div
        v-if="isEmpty(day, week)"
        class="col-span-full row-start-2 flex items-center justify-center"
      >
        <slot name="empty" />
      </div>
      <slot v-else :day="day" :week="week" :column="2" :layout="panel.layout" />
    </template>
  </ScheduleDayTrack>

  <div v-else class="grid w-full items-stretch gap-2" :style="weekGridStyle">
    <ScheduleStartTimeColumn
      :rows="layout.rows"
      :clickable="clickableTimes"
      @select="emit('select-time')"
    />
    <div
      v-if="$slots.corner"
      class="relative top-1 flex items-center justify-center [grid-column:1] [grid-row:1]"
    >
      <slot name="corner" />
    </div>
    <template v-for="(day, dayIndex) in shownDays" :key="day">
      <ScheduleDayHeader
        :grid-column="dayIndex + 2"
        :label="formatDayName(day)"
        :is-clickable="clickableDays"
        @click.stop="onDayClick(day, $event)"
      />
      <slot :day="day" :week="0" :column="dayIndex + 2" :layout="layout" />
    </template>
  </div>
</template>
