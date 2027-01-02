<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue';
import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import type { CourseState } from '@/modules/courses/utils/courseResolution';
import { nextOpenDayIndex } from '@/modules/courses/utils/setupDays';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { useSchedulePager } from '@/modules/schedule/composables/useSchedulePager';
import { useTimetableLayout } from '@/modules/schedule/composables/useTimetableLayout';
import { useWeekFit } from '@/modules/schedule/composables/useWeekFit';
import {
  dayOfPage,
  onlyWeek,
  pageBeside,
  pageOf,
} from '@/modules/schedule/utils/schedulePages';

import ScheduleGrid from '@/modules/schedule/components/ScheduleGrid.vue';
import ScheduleLessonGroup from '@/modules/schedule/components/ScheduleLessonGroup.vue';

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

const { days, getDisplayName } = useScheduleDisplay();
const root = useTemplateRef('root');
const showsWeek = useWeekFit(root, () => days.value.length);

const { layout, dayLayoutOf, lessonGroupsOf } = useTimetableLayout({
  lessons: () => props.lessons,
  days: () => days.value,
  config: () => props.config,
});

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

// The choice reads as a week, so single days start with its first, whatever today is.
const dayPager = useSchedulePager((page, direction) =>
  pageBeside(page, direction, onlyWeek(days.value)),
);
dayPager.showPage(pageOf(0, days.value[0]!));

async function toggle(lesson: Lesson) {
  if (!lesson.courseId || !isToggleable(lesson)) return;
  emit('toggle', lesson.courseId);

  if (showsWeek.value) return;
  await nextTick();
  const nextIndex = nextOpenDayIndex(
    days.value,
    days.value.indexOf(dayOfPage(dayPager.selectedPage.value)),
    props.lessons,
    props.states,
  );
  if (nextIndex === null) return;

  // Right away: after a pause, the day would seem to turn by itself.
  void dayPager.goToPage(pageOf(0, days.value[nextIndex]!));
}
</script>

<template>
  <div ref="root" class="flex flex-col">
    <ScheduleGrid
      v-if="showsWeek !== null"
      :pager="dayPager"
      :single-day="!showsWeek"
      :layout="layout"
      :day-layout="dayLayoutOf"
      bleed-class="-mx-6 px-6"
    >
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
  </div>
</template>
