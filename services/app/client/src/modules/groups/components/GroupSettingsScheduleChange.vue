<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ChevronRight } from '@lucide/vue';
import { useImpliedCourse } from '@/modules/courses/composables/useImpliedCourse';
import { courseLabel } from '@/modules/courses/utils/subjectLabels';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import type { Lesson } from '@/modules/schedule/types';
import { lessonsSlotRange } from '@/modules/schedule/utils/lesson';
import { scheduleLessonRoute } from '@/modules/schedule/utils/routes';

const props = defineProps<{
  /** The lesson as its change turns it out. */
  lesson: Lesson;
  /** The lesson as the weekly schedule holds it. */
  original: Lesson;
  /** The day the lesson falls on with its change, as YYYY-MM-DD. */
  date: string;
  /** Whether the row opens its change for editing instead of the lesson. */
  editable: boolean;
  separator: boolean;
}>();
const emit = defineEmits<{ edit: [] }>();

const i18n = useI18n();
const { t } = i18n;
const te = i18n.te.bind(i18n);
const groupId = useGroupPageId();
const { formatDayName, getDisplayName } = useScheduleDisplay();

const lessonRoute = computed(() => ({
  ...scheduleLessonRoute(groupId, props.date, props.original.id),
  query: { from: 'changes' },
}));

const courseIsImplied = useImpliedCourse(() => props.lesson);
/** A change without a course affects everyone, which goes without saying. */
const course = computed(() => {
  const { courseId, courseName } = props.lesson;
  if (!courseId || courseIsImplied.value) return null;
  return courseName
    ? courseLabel(courseName, t, te)
    : t('schedule.changes.specific_course');
});

function periodLabel(lesson: Lesson) {
  const { firstSlot, lastSlot } = lessonsSlotRange([lesson]);
  return firstSlot === lastSlot
    ? t('schedule.period', { slot: firstSlot })
    : t('schedule.periods', { first: firstSlot, last: lastSlot });
}

/** The subject, day and periods the change took the place of. */
const replaced = computed(() => {
  const { lesson, original } = props;
  const changedFrom = (label: (lesson: Lesson) => string) =>
    label(lesson) === label(original) ? [] : [label(original)];
  return [
    ...changedFrom(getDisplayName),
    ...changedFrom(({ day }) => formatDayName(day)),
    ...changedFrom(periodLabel),
  ].join(', ');
});

/** The new room, with the old one where nothing else changed. */
const newRoom = computed(() => {
  const { room } = props.lesson;
  const original = props.original.room;
  if (!room || room === original) return null;
  return original && !replaced.value
    ? t('schedule.room_change', { room, original })
    : `${t('schedule.editor.fields.room.label')} ${room}`;
});
</script>

<template>
  <BaseList
    :to="editable ? undefined : lessonRoute"
    :separator="separator"
    @click="editable && emit('edit')"
  >
    <template #label>
      {{ getDisplayName(lesson) }}
      <span v-if="course" class="font-normal text-on-ghost-muted">
        {{ course }}
      </span>
    </template>

    <template v-if="lesson.cancelled || newRoom || replaced" #desc>
      <span v-if="lesson.cancelled" class="font-medium text-danger">
        {{ t('schedule.cancelled') }}
      </span>
      <span v-else class="flex flex-wrap gap-x-3 gap-y-1">
        <span v-if="newRoom">{{ newRoom }}</span>
        <span v-if="replaced">
          {{ t('schedule.changes.instead_of', { original: replaced }) }}
        </span>
      </span>
    </template>

    <template #value>{{ periodLabel(lesson) }}</template>

    <ChevronRight
      v-if="editable"
      :size="20"
      class="-ml-1 shrink-0 text-on-ghost-muted"
      aria-hidden="true"
    />
  </BaseList>
</template>
