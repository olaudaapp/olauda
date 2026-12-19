<script setup lang="ts">
import { computed } from 'vue';
import { useWindowScroll } from '@vueuse/core';
import type {
  ScheduleLayout,
  ScheduleNowLabel,
} from '@/modules/schedule/types';
import type { SchedulePager } from '@/modules/schedule/composables/useSchedulePager';
import { useIsPhoneViewport } from '@/common/composables/useViewport';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';

import ScheduleDayTrack from './ScheduleDayTrack.vue';
import ScheduleStartTimeColumn from './ScheduleStartTimeColumn.vue';
import ScheduleDayHeader from './ScheduleDayHeader.vue';

const props = withDefaults(
  defineProps<{
    /** The schedule pages through dates; setup screens show a single weekly template. */
    pager: SchedulePager;
    singleDay?: boolean;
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
    bleedClass?: string;
    bottomBleedClass?: string;
    /** Keeps the day headings or phone picker visible while the schedule scrolls. */
    stickyHeader?: boolean;
    /**
     * The schedule has no lessons at all: hides period slots and renders the
     * `#empty` slot across the body of the day or week view instead.
     */
    empty?: boolean;
  }>(),
  {
    singleDay: false,
    dayLayout: undefined,
    labelledRows: undefined,
    hidesTimes: undefined,
    nowLabel: undefined,
    tabLabel: undefined,
    tabCaption: undefined,
    dayHeading: undefined,
    daySubheading: undefined,
    currentPage: null,
    clickableDays: false,
    bleedClass: undefined,
    bottomBleedClass: undefined,
    stickyHeader: false,
    empty: false,
  },
);

const emit = defineEmits<{
  (e: 'select-day', day: number, event: MouseEvent): void;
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
  /** Shown across the day or week body when `empty` is set. */
  empty?(): unknown;
}>();

const { days, formatDayName } = useScheduleDisplay();
const isPhone = useIsPhoneViewport();
const { y: scrollY } = useWindowScroll();
const isScrolled = computed(() => scrollY.value > 0);

const tabLabelOf = (day: number, week: number) =>
  props.tabLabel?.(day, week) ?? formatDayName(day, 'short');

/** A day one cell fills whole takes the screen, all of it in that cell. */
const dayPanelOf = (day: number, week: number) => {
  const layout = props.dayLayout?.(day, week) ?? props.layout;
  const fillsScreen = props.empty || (props.hidesTimes?.(day, week) ?? false);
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
    v-if="singleDay || isPhone"
    :pager="pager"
    :days="days"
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
        v-if="!empty && !hidesTimes?.(day, week)"
        :rows="panel.layout.rows"
        :labelled-rows="labelledRows?.(day, week)"
        :now-label="nowLabel?.(day, week)"
        @toggle-now-time="emit('toggle-now-time')"
      />

      <ScheduleDayHeader
        :key="page"
        :class="{
          'sticky top-(--schedule-sticky-top) z-(--z-docked)': stickyHeader,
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
      </ScheduleDayHeader>

      <div
        v-if="empty"
        class="col-span-full row-start-2 flex items-center justify-center"
      >
        <slot name="empty" />
      </div>
      <slot v-else :day="day" :week="week" :column="2" :layout="panel.layout" />
    </template>
  </ScheduleDayTrack>

  <div v-else class="flex min-w-0 flex-1 flex-col">
    <!-- A horizontal scroller would trap sticky headings. A pinned week
         switches to a single day before its columns stop fitting. -->
    <BaseTableWrapper
      :class="{ 'flex-1': !empty, 'overflow-visible!': stickyHeader }"
    >
      <div class="min-w-fit" :class="{ 'min-h-full': !empty }">
        <div
          class="grid grid-cols-[2.5rem_repeat(5,minmax(9rem,1fr))] gap-2 items-stretch w-full"
          :style="empty ? undefined : layout.gridStyle"
        >
          <ScheduleStartTimeColumn v-if="!empty" :rows="layout.rows" />
          <div
            v-if="stickyHeader"
            aria-hidden="true"
            class="sticky top-(--header-height) z-3 col-span-full row-start-1 bg-canvas"
          />
          <template v-for="(day, dayIndex) in days" :key="day">
            <ScheduleDayHeader
              :class="{ 'sticky top-(--header-height) z-3': stickyHeader }"
              :grid-column="dayIndex + 2"
              :label="formatDayName(day)"
              :is-clickable="clickableDays"
              @click.stop="onDayClick(day, $event)"
            />
            <slot
              v-if="!empty"
              :day="day"
              :week="0"
              :column="dayIndex + 2"
              :layout="layout"
            />
          </template>
        </div>
      </div>
    </BaseTableWrapper>

    <div v-if="empty" class="flex flex-1 items-center justify-center">
      <slot name="empty" />
    </div>
  </div>
</template>
