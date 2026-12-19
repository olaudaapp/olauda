<script setup lang="ts">
import { computed } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import { Plus } from '@lucide/vue';
import type {
  Lesson,
  ScheduleConfig,
  ScheduleLayout,
  ScheduleSubject,
} from '@/modules/schedule/types';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { useSchedulePager } from '@/modules/schedule/composables/useSchedulePager';
import {
  buildScheduleLayout,
  lessonRowsOf,
} from '@/modules/schedule/utils/layout';
import { daysSinceMonday } from '@/modules/schedule/utils/weekday';
import {
  groupOverlappingLessons,
  lessonGroupsByDay,
  lessonSpan,
  resolveLessonSubject,
  subjectsById,
} from '@/modules/schedule/utils/lesson';

import ScheduleGrid from '@/modules/schedule/components/ScheduleGrid.vue';
import ScheduleLessonGroup from '@/modules/schedule/components/ScheduleLessonGroup.vue';

const {
  days,
  scheduleConfig: displayScheduleConfig,
  getDisplayName,
} = useScheduleDisplay();

const props = withDefaults(
  defineProps<{
    lessons: Lesson[];
    subjects?: ScheduleSubject[];
    scheduleConfig?: ScheduleConfig;
    initialDay?: number;
    inModal?: boolean;
    selectedLessonIds?: ReadonlySet<string>;
    isEditable?: boolean;
    individualCourses?: boolean;
  }>(),
  {
    subjects: undefined,
    scheduleConfig: undefined,
    initialDay: undefined,
    inModal: false,
    selectedLessonIds: undefined,
    isEditable: false,
    individualCourses: false,
  },
);

const activeScheduleConfig = computed(
  () => props.scheduleConfig ?? displayScheduleConfig.value,
);

const emit = defineEmits<{
  (e: 'select-lesson', lesson: Lesson, event?: MouseEvent): void;
  (e: 'select-day', day: number, event?: MouseEvent): void;
  (e: 'add-lesson', payload: { day: number; slot: number }): void;
  (e: 'contextmenu-lesson', lesson: Lesson, event: UIEvent): void;
}>();

const layout = computed(() =>
  buildScheduleLayout(activeScheduleConfig.value, days),
);

const dayLayouts = computed(
  () =>
    new Map(
      days.map((day) => [
        day,
        buildScheduleLayout(activeScheduleConfig.value, [day]),
      ]),
    ),
);

const dayLayoutOf = (day: number) => dayLayouts.value.get(day) ?? layout.value;

const displayLessons = computed(() => {
  if (!props.lessons || props.lessons.length === 0) return [];
  if (!props.subjects || props.subjects.length === 0) return props.lessons;

  const subjectMap = subjectsById(props.subjects);

  return props.lessons.map((lesson) => {
    const { subjectName, courses, ownCourse } = resolveLessonSubject(
      lesson,
      subjectMap,
    );

    // A lesson bound to a course speaks for itself; only lessons that stand for
    // every course of their subject get the summarised course info.
    if (ownCourse) {
      return {
        ...lesson,
        courseId: ownCourse.id,
        courseName: ownCourse.name,
        subjectName,
      };
    }

    if (props.individualCourses || courses.length > 1) {
      return {
        ...lesson,
        ...(courses.length > 1 && !props.individualCourses
          ? { courseCount: courses.length }
          : {}),
        subjectName,
      };
    }

    const [c] = courses;
    if (c) {
      return {
        ...lesson,
        courseId: c.id,
        courseName: c.name,
        subjectName,
      };
    }

    return { ...lesson, subjectName };
  });
});

const lessonGroupsOfDay = computed(() =>
  lessonGroupsByDay(groupOverlappingLessons(displayLessons.value)),
);

const lessonGroupsOf = (day: number) => lessonGroupsOfDay.value.get(day) ?? [];

const coveredSlots = computed(() => {
  const set = new Set<string>();
  props.lessons.forEach((lesson) => {
    const slot = Number(lesson.slot);
    for (let i = 0; i < lessonSpan(lesson); i++) {
      set.add(`${lesson.day}-${slot + i}`);
    }
  });
  return set;
});

const emptyRowsOf = (day: number, dayLayout: ScheduleLayout) =>
  lessonRowsOf(dayLayout).filter(
    (row) => !coveredSlots.value.has(`${day}-${row.slot}`),
  );

// Adds another lesson to a slot that is already taken, which in an Abitur
// group is how a second course of the same hour gets scheduled.
const onAddToGroup = (group: Lesson[]) => {
  const [first] = group;
  if (!first) return;
  emit('add-lesson', { day: first.day, slot: first.slot });
};

// The week needs 50rem plus the modal's inner and outer gutters.
const narrowModal = useMediaQuery('(width < 55rem)');
const dayPager = useSchedulePager(days.length);
const initialIndex =
  props.initialDay === undefined
    ? daysSinceMonday(new Date())
    : days.indexOf(props.initialDay);
dayPager.showPage(
  initialIndex >= 0 && initialIndex < days.length ? initialIndex : 0,
);
</script>

<template>
  <ScheduleGrid
    :pager="dayPager"
    :single-day="inModal && narrowModal"
    :sticky-header="inModal"
    :layout="layout"
    :day-layout="dayLayoutOf"
    :clickable-days="isEditable"
    :bleed-class="inModal ? '-mx-4 px-4' : '-mx-6 px-6'"
    :class="{
      '[&_[data-day-circle]]:text-sm [&_[data-day-picker]]:bg-canvas': inModal,
    }"
    @select-day="(day, event) => emit('select-day', day, event)"
  >
    <template #default="{ day, column, layout: dayLayout }">
      <ScheduleLessonGroup
        v-for="{ key, lessons: group } in lessonGroupsOf(day)"
        :key="key"
        :group="group"
        :is-clickable="isEditable"
        :has-context-menu="isEditable"
        :selected-lesson-ids="selectedLessonIds"
        :can-add-lesson="isEditable && individualCourses"
        :time="dayLayout.differingTimeOf(group)"
        :get-display-name="getDisplayName"
        :style="dayLayout.groupStyle(group, column)"
        @select-lesson="(lesson, event) => emit('select-lesson', lesson, event)"
        @contextmenu-lesson="
          (lesson, event) => emit('contextmenu-lesson', lesson, event)
        "
        @add-lesson="onAddToGroup(group)"
      />

      <template v-if="isEditable">
        <button
          v-for="row in emptyRowsOf(day, dayLayout)"
          :key="`empty-${row.slot}`"
          type="button"
          class="min-h-13.5 border border-dashed border-ghost-border hover:border-action/50 hover:bg-action/5 rounded-md max-xs:rounded-lg transition-all flex items-center justify-center group cursor-pointer"
          :style="{ gridColumn: column, gridRow: row.gridRow }"
          @click.stop="emit('add-lesson', { day, slot: row.slot })"
        >
          <Plus
            class="text-on-ghost-muted group-hover:text-action transition-transform group-hover:scale-110"
            :size="20"
          />
        </button>
      </template>
    </template>
  </ScheduleGrid>
</template>
