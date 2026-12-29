<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useImpliedCourse } from '@/modules/courses/composables/useImpliedCourse';
import type { Lesson } from '@/modules/schedule/types';
import {
  lessonCourseId,
  lessonsSlotRange,
  lessonSubjectId,
  periodsLabel,
  replacedInLesson,
} from '@/modules/schedule/utils/lesson';

const props = defineProps<{
  lesson: Lesson;
  dayHeading: string;
  time: string;
  getDisplayName: (lesson: Lesson) => string;
}>();

const { t } = useI18n();

const replaced = computed(() =>
  replacedInLesson(props.lesson, props.getDisplayName),
);

const courseIsImplied = useImpliedCourse(() => ({
  subjectId: lessonSubjectId(props.lesson),
  courseId: lessonCourseId(props.lesson),
}));

const periodLabel = computed(() =>
  periodsLabel(lessonsSlotRange([props.lesson]), t),
);
</script>

<template>
  <header class="flex flex-col gap-4">
    <div>
      <div class="flex flex-wrap items-baseline gap-x-3">
        <h1
          class="min-w-0 wrap-anywhere"
          :class="{ 'text-on-ghost-muted': lesson.cancelled }"
        >
          <span
            v-if="replaced.name"
            class="line-through font-normal text-on-ghost-muted mr-2"
          >
            {{ replaced.name }}
          </span>
          {{ getDisplayName(lesson) }}
        </h1>
        <span
          v-if="lesson.courseName && !courseIsImplied"
          class="text-xl text-on-ghost-muted"
        >
          {{ lesson.courseName }}
        </span>
      </div>

      <p v-if="lesson.cancelled" class="text-xl font-bold text-danger">
        {{ t('schedule.cancelled') }}
      </p>
    </div>

    <ul class="flex flex-col text-lg text-on-ghost">
      <li>
        {{ dayHeading }}
        <span v-if="lesson.abWeek" class="ml-2 text-on-ghost-muted">{{
          t(`schedule.lesson.only_in_ab_week.${lesson.abWeek}`)
        }}</span>
      </li>
      <li>
        {{ time }}
        <span class="ml-2 text-on-ghost-muted">{{ periodLabel }}</span>
      </li>
      <li v-if="lesson.room || replaced.isRoomChanged">
        <span>
          <span
            v-if="replaced.isRoomChanged && replaced.room"
            class="line-through text-on-ghost-muted mr-2"
          >
            {{ replaced.room }}
          </span>
          <span :class="{ 'font-bold': replaced.isRoomChanged }">{{
            lesson.room
          }}</span>
        </span>
      </li>
    </ul>
  </header>
</template>
