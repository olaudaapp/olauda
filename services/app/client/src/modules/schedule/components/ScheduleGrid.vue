<script setup lang="ts">
import { computed, watch } from 'vue';
import { useWindowScroll } from '@vueuse/core';
import type {
  ScheduleLayout,
  ScheduleNowLabel,
} from '@/modules/schedule/types';
import {
  useSchedulePager,
  type SchedulePager,
} from '@/modules/schedule/composables/useSchedulePager';
import { useIsPhoneViewport } from '@/common/composables/useViewport';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';

import ScheduleDayTrack from './ScheduleDayTrack.vue';
import ScheduleStartTimeColumn from './ScheduleStartTimeColumn.vue';
import ScheduleDayHeader from './ScheduleDayHeader.vue';

const props = withDefaults(
  defineProps<{
    /**
     * Pages through the days, one page per school day of each week. A pager
     * without end leads on into other weeks; the week of its selected day is
     * the one shown side by side.
     */
    pager: SchedulePager;
    /** The shown week side by side, sharing its rows. */
    layout: ScheduleLayout;
    /** Any week side by side, as it slides in or out; the shown week's rows by default. */
    weekLayout?: (week: number) => ScheduleLayout;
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
    /** The date below each weekday of the week side by side; none by default. */
    columnDate?: (day: number, week: number) => string;
    currentPage?: number | null;
    clickableDays?: boolean;
    bleedClass?: string;
    bottomBleedClass?: string;
    /** Keeps a phone's day picker and day heading on screen as it scrolls. */
    stickyHeader?: boolean;
    /**
     * The schedule has no lessons at all: hides period slots and renders the
     * `#empty` slot across the body of the day or week view instead.
     */
    empty?: boolean;
  }>(),
  {
    dayLayout: undefined,
    weekLayout: undefined,
    labelledRows: undefined,
    hidesTimes: undefined,
    nowLabel: undefined,
    tabLabel: undefined,
    tabCaption: undefined,
    dayHeading: undefined,
    daySubheading: undefined,
    columnDate: undefined,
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

// The parent creates the pager once and never swaps it.
const { hasPaged, selectedPage, skipToPage } = props.pager;

const shownWeek = computed(() => Math.floor(selectedPage.value / days.length));
const isCurrent = (week: number, dayIndex: number) =>
  week * days.length + dayIndex === props.currentPage;

/** Slides the week side by side along as the shown week changes. */
const {
  trackRef: weekTrackRef,
  activePage: activeWeek,
  selectedPage: selectedWeek,
  incomingPage: incomingWeek,
  settling: weekSettling,
  goToPage: goToWeek,
  showPage: showWeek,
  panelStyle: weekPanelStyle,
  onPanelTransitionEnd: onWeekTransitionEnd,
} = useSchedulePager();

showWeek(shownWeek.value);

watch(shownWeek, (week) => {
  if (week === selectedWeek.value) return;
  if (hasPaged.value) {
    void goToWeek(week);
    return;
  }
  showWeek(week);
});

// A week swiped to keeps the weekday that was selected.
watch(selectedWeek, (week) => {
  const weeksAway = week - shownWeek.value;
  if (weeksAway !== 0) skipToPage(selectedPage.value + weeksAway * days.length);
});

const weekPanels = computed(() => {
  const weeks =
    incomingWeek.value === null
      ? [activeWeek.value]
      : [activeWeek.value, incomingWeek.value];
  return weeks.map((week) => ({
    week,
    layout: props.weekLayout?.(week) ?? props.layout,
  }));
});

const tabLabelOf = (day: number, week: number) =>
  props.tabLabel?.(day, week) ?? formatDayName(day, 'short');

/** A day one cell fills whole takes the screen, all of it in that cell. */
const phonePanelOf = (day: number, week: number) => {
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
    v-if="isPhone"
    :pager="pager"
    :days="days"
    :tab-label="tabLabelOf"
    :tab-caption="tabCaption"
    :tab-aria-label="dayHeading"
    :panel-of="phonePanelOf"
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
        }"
        :grid-column="2"
        standalone
        :label="dayHeading?.(day, week) ?? formatDayName(day)"
        :sublines="daySubheading?.(day, week)"
        :is-current="page === currentPage"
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
    <BaseTableWrapper :class="{ 'flex-1': !empty }">
      <div
        ref="weekTrackRef"
        class="relative min-w-fit overflow-x-clip touch-pan-y scroll-mt-(--header-height)"
        :class="{ 'min-h-full': !empty }"
      >
        <div
          v-for="{ week, layout: panelLayout } in weekPanels"
          :key="week"
          class="grid gap-2 items-stretch w-full"
          :class="[
            empty
              ? 'grid-cols-[repeat(5,minmax(9rem,1fr))]'
              : 'grid-cols-[2.5rem_repeat(5,minmax(9rem,1fr))]',
            week === activeWeek ? 'relative' : 'absolute inset-x-0 top-0',
            { 'transition-transform duration-300 ease-out': weekSettling },
          ]"
          :style="
            empty
              ? [weekPanelStyle(week)]
              : [weekPanelStyle(week), panelLayout.gridStyle]
          "
          @transitionend="onWeekTransitionEnd"
        >
          <ScheduleStartTimeColumn v-if="!empty" :rows="panelLayout.rows" />

          <template v-for="(day, dayIndex) in days" :key="day">
            <ScheduleDayHeader
              :grid-column="empty ? dayIndex + 1 : dayIndex + 2"
              :label="formatDayName(day)"
              :date="columnDate?.(day, week)"
              :is-current="isCurrent(week, dayIndex)"
              :is-clickable="clickableDays"
              @click.stop="onDayClick(day, $event)"
            />

            <slot
              v-if="!empty"
              :day="day"
              :week="week"
              :column="dayIndex + 2"
              :layout="panelLayout"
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
