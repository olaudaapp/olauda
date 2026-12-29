<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, watch } from 'vue';
import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import type { CourseState } from '@/modules/courses/utils/courseResolution';
import { nextOpenDayIndex } from '@/modules/courses/utils/setupDays';
import { useIsPhoneViewport } from '@/common/composables/useViewport';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { useSchedulePager } from '@/modules/schedule/composables/useSchedulePager';
import {
  dayOfPage,
  onlyWeek,
  pageBeside,
  pageOf,
} from '@/modules/schedule/utils/schedulePages';
import { buildScheduleLayout } from '@/modules/schedule/utils/layout';
import {
  groupOverlappingLessons,
  lessonGroupsByDay,
} from '@/modules/schedule/utils/lesson';

import ScheduleGrid from '@/modules/schedule/components/ScheduleGrid.vue';
import ScheduleLessonGroup from '@/modules/schedule/components/ScheduleLessonGroup.vue';

const AUTO_ADVANCE_DELAY_MS = 280;

const props = defineProps<{
  lessons: Lesson[];
  config: ScheduleConfig;
  states: ReadonlyMap<string, CourseState>;
  canToggle: (courseId: string) => boolean;
}>();

const emit = defineEmits<{
  toggle: [courseId: string];
}>();

const SETTLED: ReadonlySet<CourseState> = new Set([
  'locked',
  'picked',
  'implied',
]);

const isPhone = useIsPhoneViewport();
const { days, getDisplayName } = useScheduleDisplay();

const layout = computed(() =>
  buildScheduleLayout(() => props.config, days.value),
);

const dayLayouts = computed(
  () =>
    new Map(
      days.value.map((day) => [
        day,
        buildScheduleLayout(() => props.config, [day]),
      ]),
    ),
);

const dayLayoutOf = (day: number) => dayLayouts.value.get(day) ?? layout.value;

// Parallel courses of one slot share a cell, the way the schedule shows them.
const lessonGroupsOfDay = computed(() =>
  lessonGroupsByDay(groupOverlappingLessons(props.lessons)),
);

const lessonGroupsOf = (day: number) => lessonGroupsOfDay.value.get(day) ?? [];

const isSettled = (lesson: Lesson) => {
  const state = lesson.courseId ? props.states.get(lesson.courseId) : undefined;
  return state !== undefined && SETTLED.has(state);
};

// A settled course is highlighted the way a selected lesson is.
const settledLessonIds = computed(
  () => new Set(props.lessons.filter(isSettled).map((lesson) => lesson.id)),
);

const isToggleable = (lesson: Lesson) =>
  !!lesson.courseId && props.canToggle(lesson.courseId);

// Lessons that can never be picked (Dalton, course-less lessons, ruled-out
// options) recede visually so selectable courses stand out right away.
const isUnselectable = (lesson: Lesson) =>
  !isToggleable(lesson) && !isSettled(lesson);

// The choice reads as a week, so a phone starts it whatever today is.
const dayPager = useSchedulePager((page, direction) =>
  pageBeside(page, direction, onlyWeek(days.value)),
);
dayPager.showPage(pageOf(0, days.value[0]!));

let autoAdvanceTimer: ReturnType<typeof setTimeout> | null = null;
const cancelAutoAdvance = () => {
  if (autoAdvanceTimer) {
    clearTimeout(autoAdvanceTimer);
    autoAdvanceTimer = null;
  }
};

watch(dayPager.selectedPage, cancelAutoAdvance);
onBeforeUnmount(cancelAutoAdvance);

async function toggle(lesson: Lesson) {
  if (!lesson.courseId || !isToggleable(lesson)) return;
  cancelAutoAdvance();
  emit('toggle', lesson.courseId);

  if (!isPhone.value) return;
  await nextTick();
  const currentPage = dayPager.selectedPage.value;
  const nextIndex = nextOpenDayIndex(
    days.value,
    days.value.indexOf(dayOfPage(currentPage)),
    props.lessons,
    props.states,
  );
  if (nextIndex === null) return;
  const nextPage = pageOf(0, days.value[nextIndex]!);

  // A short beat lets the checkmark register before the next day slides in.
  autoAdvanceTimer = setTimeout(() => {
    autoAdvanceTimer = null;
    if (dayPager.selectedPage.value === currentPage) {
      void dayPager.goToPage(nextPage);
    }
  }, AUTO_ADVANCE_DELAY_MS);
}
</script>

<template>
  <ScheduleGrid :pager="dayPager" :layout="layout" :day-layout="dayLayoutOf">
    <template #default="{ day, column, layout: dayLayout }">
      <ScheduleLessonGroup
        v-for="{ key, lessons: group } in lessonGroupsOf(day)"
        :key="key"
        :group="group"
        :is-clickable="isToggleable"
        :is-muted="isUnselectable"
        :selected-lesson-ids="settledLessonIds"
        single-select
        is-timetable
        :time="dayLayout.differingTimeOf(group)"
        :get-display-name="getDisplayName"
        :style="dayLayout.groupStyle(group, column)"
        @select-lesson="toggle"
      />
    </template>
  </ScheduleGrid>
</template>
