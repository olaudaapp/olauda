<script setup lang="ts">
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Plus } from '@lucide/vue';
import type {
  Lesson,
  ScheduleConfig,
  ScheduleLayout,
  ScheduleSubject,
} from '@/modules/schedule/types';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { useSchedulePager } from '@/modules/schedule/composables/useSchedulePager';
import { freeAbWeek } from '@/modules/schedule/utils/abWeeks';
import {
  buildScheduleLayout,
  lessonRowsOf,
} from '@/modules/schedule/utils/layout';
import { weekdayOf } from '@/modules/schedule/utils/weekday';
import {
  groupOverlappingLessons,
  lessonGroupsByDay,
  lessonSpan,
  resolveLessonSubject,
  subjectsById,
} from '@/modules/schedule/utils/lesson';

import ScheduleGrid from '@/modules/schedule/components/ScheduleGrid.vue';
import ScheduleLessonGroup from '@/modules/schedule/components/ScheduleLessonGroup.vue';

const { t } = useI18n();
const {
  scheduleConfig: displayScheduleConfig,
  formatDayName,
  getDisplayName,
} = useScheduleDisplay();

const props = defineProps<{
  lessons: Lesson[];
  /** The weekdays shown. They stay the same: other ones need a schedule of their own. */
  days: readonly number[];
  subjects?: ScheduleSubject[];
  scheduleConfig?: ScheduleConfig;
  selectedLessonIds?: ReadonlySet<string>;
  /** The empty field a lesson is being added in. */
  activeField?: { day: number; slot: number } | null;
  /** The schedule shares the screen with a panel, so its days may get narrower. */
  besidePanel?: boolean;
  isEditable?: boolean;
  individualCourses?: boolean;
}>();

/** The day a phone shows; today at first, unless one is given. */
const shownDay = defineModel<number>('day');

const activeScheduleConfig = computed(
  () => props.scheduleConfig ?? displayScheduleConfig.value,
);

const emit = defineEmits<{
  (e: 'select-lesson', lesson: Lesson, event?: MouseEvent): void;
  (e: 'select-day', day: number, event?: MouseEvent): void;
  (e: 'select-time'): void;
  (e: 'add-lesson', payload: { day: number; slot: number }): void;
  (e: 'contextmenu-lesson', lesson: Lesson, event: MouseEvent): void;
}>();

const layout = computed(() =>
  buildScheduleLayout(activeScheduleConfig.value, props.days),
);

const dayLayouts = computed(
  () =>
    new Map(
      props.days.map((day) => [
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

/** The periods a lesson can be added in; none while the schedule is only shown. */
const emptyRowsOf = (day: number, dayLayout: ScheduleLayout) =>
  props.isEditable
    ? lessonRowsOf(dayLayout).filter(
        (row) => !coveredSlots.value.has(`${day}-${row.slot}`),
      )
    : [];

/**
 * Every empty field names its day. Formatted once per day, as names are slow
 * to format and the grid updates with every key in the lesson form.
 */
const dayNames = computed(
  () => new Map(props.days.map((day) => [day, formatDayName(day)])),
);

/*
 * A taken slot still takes more where courses run in parallel, and where its
 * lessons leave one of A and B weeks free.
 */
const canAddTo = (group: Lesson[]) =>
  props.isEditable && (props.individualCourses || freeAbWeek(group) !== null);

const onAddToGroup = (group: Lesson[]) => {
  const [first] = group;
  if (!first) return;
  emit('add-lesson', { day: first.day, slot: first.slot });
};

const isActiveField = (day: number, slot: number) =>
  props.activeField?.day === day && props.activeField.slot === slot;

const dayPager = useSchedulePager(props.days.length);
const { showPage, selectedPage } = dayPager;
const firstIndex = props.days.indexOf(shownDay.value ?? weekdayOf(new Date()));
showPage(Math.max(firstIndex, 0));
watch(selectedPage, (page) => (shownDay.value = props.days[page]));
</script>

<template>
  <ScheduleGrid
    :pager="dayPager"
    :days="days"
    :layout="layout"
    :day-layout="dayLayoutOf"
    :clickable-days="isEditable"
    :clickable-times="isEditable"
    :narrow-days="besidePanel"
    bleed-class="-mx-6 px-6"
    @select-day="(day, event) => emit('select-day', day, event)"
    @select-time="emit('select-time')"
  >
    <template #default="{ day, column, layout: dayLayout }">
      <ScheduleLessonGroup
        v-for="{ key, lessons: group } in lessonGroupsOf(day)"
        :key="key"
        :group="group"
        :is-clickable="isEditable"
        :has-context-menu="isEditable"
        :selected-lesson-ids="selectedLessonIds"
        is-timetable
        :can-add-lesson="canAddTo(group)"
        :time="dayLayout.differingTimeOf(group)"
        :get-display-name="getDisplayName"
        :style="dayLayout.groupStyle(group, column)"
        @select-lesson="(lesson, event) => emit('select-lesson', lesson, event)"
        @contextmenu-lesson="
          (lesson, event) => emit('contextmenu-lesson', lesson, event)
        "
        @add-lesson="onAddToGroup(group)"
      />

      <!-- The fields appear in place as editing starts, and go as it ends. -->
      <TransitionGroup
        enter-from-class="opacity-0"
        leave-to-class="opacity-0"
        enter-active-class="duration-(--duration-split-list)!"
        leave-active-class="duration-200! pointer-events-none"
      >
        <button
          v-for="row in emptyRowsOf(day, dayLayout)"
          :key="`empty-${row.slot}`"
          type="button"
          :aria-label="
            t('schedule.actions.add_lesson', {
              day: dayNames.get(day),
              slot: row.slot,
            })
          "
          class="min-h-13.5 border border-dashed hover:border-action/50 hover:bg-action/5 rounded-xl transition-all flex items-center justify-center group cursor-pointer"
          :class="
            isActiveField(day, row.slot)
              ? 'border-action bg-action/10'
              : 'border-ghost-border'
          "
          :style="{ gridColumn: column, gridRow: row.gridRow }"
          @click.stop="emit('add-lesson', { day, slot: row.slot })"
        >
          <Plus
            class="text-on-ghost-muted group-hover:text-action transition-transform group-hover:scale-110"
            :size="20"
          />
        </button>
      </TransitionGroup>
    </template>
  </ScheduleGrid>
</template>
