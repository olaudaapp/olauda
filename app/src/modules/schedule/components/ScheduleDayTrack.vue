<script setup lang="ts" generic="Panel extends ScheduleDayPanel">
import { computed, ref, watch, type ComponentPublicInstance } from 'vue';
import { useEventListener, useResizeObserver } from '@vueuse/core';
import ScheduleDayPicker from './ScheduleDayPicker.vue';
import type { ScheduleDayPanel } from '@/modules/schedule/types';
import {
  useSchedulePager,
  type SchedulePager,
} from '@/modules/schedule/composables/useSchedulePager';

const props = withDefaults(
  defineProps<{
    /** Pages through the days, one page per school day of each week. */
    pager: SchedulePager;
    days: readonly number[];
    tabLabel: (day: number, week: number) => string;
    tabCaption?: (day: number, week: number) => string;
    panelOf: (day: number, week: number) => Panel;
    currentPage?: number | null;
    /**
     * Pulls the track out through the padding around it, so days slide in
     * from the edge of the screen instead of the edge of the content.
     */
    bleedClass?: string;
    /**
     * Pulls the days down through the padding below them as well, so a swipe
     * anywhere down to the bottom of the screen still turns them.
     */
    bottomBleedClass?: string;
  }>(),
  {
    tabCaption: undefined,
    currentPage: null,
    bleedClass: '-mx-4 px-4',
    bottomBleedClass: undefined,
  },
);

defineSlots<{
  default(slotProps: {
    day: number;
    week: number;
    page: number;
    panel: Panel;
  }): unknown;
}>();

// The parent creates the pager once and never swaps it.
const {
  trackRef,
  pageCount,
  activePage,
  selectedPage,
  incomingPage,
  settling,
  goToPage,
  panelStyle,
  onPanelTransitionEnd,
} = props.pager;

const weekOf = (page: number) => Math.floor(page / props.days.length);
const dayOf = (page: number) =>
  props.days[page - weekOf(page) * props.days.length] ?? 0;

// Only days that run on without end lead from one week into the next.
const spansWeeks = pageCount === undefined;

/** Swipes the day picker a week at a time, kept on the selected day's week. */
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
showWeek(weekOf(selectedPage.value));

const bindWeekTrack = (el: Element | ComponentPublicInstance | null) => {
  weekTrackRef.value = spansWeeks && el instanceof HTMLElement ? el : null;
};

// A day reached by a swipe brings its week along the same way; one shown
// outright replaces the week as well.
watch(
  () => weekOf(selectedPage.value),
  (week) => {
    if (week === selectedWeek.value) return;
    if (incomingPage.value === null) showWeek(week);
    else void goToWeek(week);
  },
);

// Another week keeps the weekday that was picked.
watch(selectedWeek, (week) => {
  const weeksAway = week - weekOf(selectedPage.value);
  if (weeksAway === 0) return;
  void goToPage(selectedPage.value + weeksAway * props.days.length);
});

const pickerWeeks = computed(() => {
  const weeks =
    incomingWeek.value === null
      ? [activeWeek.value]
      : [activeWeek.value, incomingWeek.value];
  return weeks.map((week) => ({
    week,
    tabs: props.days.map((day, dayIndex) => {
      const page = week * props.days.length + dayIndex;
      return {
        id: String(page),
        label: props.tabLabel(day, week),
        caption: props.tabCaption?.(day, week),
        isToday: page === props.currentPage,
      };
    }),
  }));
});

/*
 * How far the track reaches from its top down to the bottom of the screen,
 * its bottom bleed left out. A day filling the screen is measured rather than
 * stretched: beside a longer day sliding in or out, it would stretch to that
 * day's height, and shrink back with a jump once the slide ends.
 */
const screenFillHeight = ref(0);
const measureScreenFill = () => {
  const track = trackRef.value;
  if (!track) return;
  const top = track.getBoundingClientRect().top + window.scrollY;
  const bleed = parseFloat(getComputedStyle(track).paddingBottom) || 0;
  screenFillHeight.value = Math.max(
    0,
    Math.floor(window.innerHeight - top - bleed),
  );
};
// The track grows with the space it is given, so it resizes when that does.
useResizeObserver(trackRef, measureScreenFill);
useEventListener(window, 'resize', measureScreenFill, { passive: true });

const panels = computed(() => {
  const pages =
    incomingPage.value === null
      ? [activePage.value]
      : [activePage.value, incomingPage.value];
  return pages.map((page) => {
    const day = dayOf(page);
    const week = weekOf(page);
    return {
      page,
      day,
      week,
      panel: props.panelOf(day, week),
    };
  });
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="overflow-x-clip" :class="bleedClass">
      <div :ref="bindWeekTrack" class="relative touch-pan-y">
        <ScheduleDayPicker
          v-for="{ week, tabs } in pickerWeeks"
          :key="week"
          class="w-full"
          :class="[
            week === activeWeek ? 'relative' : 'absolute inset-x-0 top-0',
            { 'transition-transform duration-300 ease-out': weekSettling },
          ]"
          :style="weekPanelStyle(week)"
          :items="tabs"
          :active-id="String(selectedPage)"
          @change="(id) => goToPage(Number(id))"
          @transitionend="onWeekTransitionEnd"
        />
      </div>
    </div>

    <!-- Clipped only from the side, so the track can reach below it. -->
    <div class="flex grow flex-col overflow-x-clip" :class="bleedClass">
      <!-- Both days share one cell, so the track holds the taller of them
           while they slide instead of cutting the incoming day off. It grows
           with the space it is given, which a swipe turns the days in too. -->
      <div
        ref="trackRef"
        class="grid grow touch-pan-y"
        :class="bottomBleedClass"
      >
        <div
          v-for="{ page, day, week, panel } in panels"
          :key="page"
          :data-page="page"
          class="grid grid-cols-[2.5rem_1fr] gap-2 w-full col-start-1 row-start-1 self-start"
          :class="{ 'transition-transform duration-300 ease-out': settling }"
          :style="[
            panelStyle(page),
            panel.gridStyle,
            panel.fillsScreen && { minHeight: `${screenFillHeight}px` },
          ]"
          @transitionend="onPanelTransitionEnd"
        >
          <slot :day="day" :week="week" :page="page" :panel="panel" />
        </div>
      </div>
    </div>
  </div>
</template>
