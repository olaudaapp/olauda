<script setup lang="ts">
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { PlusIcon, TimeIcon } from '@/common/icons';
import type {
  Lesson,
  ScheduleConfig,
  ScheduleLayout,
  ScheduleSubject,
} from '@/modules/schedule/types';
import type { LessonField } from '@/modules/groups/types';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import { useSchedulePager } from '@/modules/schedule/composables/useSchedulePager';
import { useTimetableLayout } from '@/modules/schedule/composables/useTimetableLayout';
import {
  dayOfPage,
  onlyWeek,
  pageBeside,
  pageOf,
} from '@/modules/schedule/utils/schedulePages';
import { lessonRowsOf } from '@/modules/schedule/utils/layout';
import { weekdayOf } from '@/modules/schedule/utils/weekday';
import {
  lessonSpan,
  resolveLessonSubject,
  subjectsById,
} from '@/modules/schedule/utils/lesson';

import ScheduleGrid from '@/modules/schedule/components/ScheduleGrid.vue';
import ScheduleLessonGroup from '@/modules/schedule/components/ScheduleLessonGroup.vue';

const { t } = useI18n();
const { formatDayName, getDisplayName } = useScheduleDisplay();

const props = defineProps<{
  lessons: Lesson[];
  /** The weekdays shown. They stay the same: other ones need a schedule of their own. */
  days: readonly number[];
  subjects?: ScheduleSubject[];
  config: ScheduleConfig;
  selectedLessonIds?: ReadonlySet<string>;
  /** The empty field a lesson is being added in. */
  activeField?: LessonField | null;
  /** One day at a time, where the week has no room. */
  singleDay?: boolean;
  isEditable?: boolean;
  individualCourses?: boolean;
}>();

/** The day a phone shows; today at first, unless one is given. */
const shownDay = defineModel<number>('day');

const emit = defineEmits<{
  (e: 'select-lesson', lesson: Lesson, event?: MouseEvent): void;
  (e: 'select-day', day: number, event?: MouseEvent): void;
  (e: 'select-time'): void;
  (e: 'add-lesson', field: LessonField): void;
}>();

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

const { layout, dayLayoutOf, lessonGroupsOf } = useTimetableLayout({
  lessons: () => displayLessons.value,
  days: () => props.days,
  config: () => props.config,
});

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

const isActiveField = (day: number, slot: number) =>
  props.activeField?.day === day && props.activeField.slot === slot;

const dayPager = useSchedulePager((page, direction) =>
  pageBeside(page, direction, onlyWeek(props.days)),
);
const { showPage, selectedPage } = dayPager;
const firstShown = shownDay.value ?? weekdayOf(new Date());
showPage(
  pageOf(0, props.days.includes(firstShown) ? firstShown : props.days[0]!),
);
watch(selectedPage, (page) => (shownDay.value = dayOfPage(page)));
</script>

<template>
  <ScheduleGrid
    :pager="dayPager"
    :single-day="singleDay"
    :days="days"
    :layout="layout"
    :day-layout="dayLayoutOf"
    :clickable-days="isEditable"
    :clickable-times="isEditable"
    bleed-class="-mx-6 px-6"
    @select-day="(day, event) => emit('select-day', day, event)"
    @select-time="emit('select-time')"
  >
    <template #corner>
      <Transition name="fade">
        <BaseIconButton
          v-if="isEditable"
          :label="t('schedule.config.title')"
          :icon="TimeIcon"
          @click="emit('select-time')"
        />
      </Transition>
    </template>

    <template #default="{ day, column, layout: dayLayout }">
      <ScheduleLessonGroup
        v-for="{ key, lessons: group } in lessonGroupsOf(day)"
        :key="key"
        :group="group"
        :is-clickable="isEditable"
        :selected-lesson-ids="selectedLessonIds"
        is-timetable
        :time="dayLayout.differingTimeOf(group)"
        :get-display-name="getDisplayName"
        :style="dayLayout.groupStyle(group, column)"
        @select-lesson="(lesson, event) => emit('select-lesson', lesson, event)"
      />

      <!-- The fields appear in place as editing starts, and go as it ends. -->
      <TransitionGroup
        enter-from-class="opacity-0"
        leave-to-class="opacity-0"
        enter-active-class="transition-opacity! duration-split-list!"
        leave-active-class="transition-opacity! duration-200! pointer-events-none"
      >
        <button
          v-for="row in emptyRowsOf(day, dayLayout)"
          :key="`empty-${row.slot}`"
          type="button"
          aria-haspopup="menu"
          :aria-expanded="isActiveField(day, row.slot)"
          :data-field="`${day}-${row.slot}`"
          :aria-label="
            t('schedule.actions.add_lesson', {
              day: dayNames.get(day),
              slot: row.slot,
            })
          "
          class="flex min-h-13.5 items-center justify-center rounded-xl"
          :class="
            isActiveField(day, row.slot)
              ? 'bg-action text-on-action'
              : 'hover-fill hover-brighten'
          "
          :style="{ gridColumn: column, gridRow: row.gridRow }"
          @click.stop="emit('add-lesson', { day, slot: row.slot })"
        >
          <PlusIcon :size="20" />
        </button>
      </TransitionGroup>
    </template>
  </ScheduleGrid>
</template>
