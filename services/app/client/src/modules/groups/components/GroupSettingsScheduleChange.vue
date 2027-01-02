<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { ChevronRightIcon } from '@/common/icons';
import { useImpliedCourse } from '@/modules/courses/composables/useImpliedCourse';
import { courseLabel } from '@/modules/courses/utils/subjectLabels';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import ScheduleChangeOutcome from '@/modules/schedule/components/ScheduleChangeOutcome.vue';
import type { Lesson } from '@/modules/schedule/types';
import {
  lessonsSlotRange,
  periodsLabel,
} from '@/modules/schedule/utils/lesson';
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
const { getDisplayName } = useScheduleDisplay();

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
</script>

<template>
  <BaseList
    :value="periodsLabel(lessonsSlotRange([lesson]), t)"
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

    <template #desc>
      <ScheduleChangeOutcome :lesson="lesson" :original="original" />
    </template>

    <ChevronRightIcon
      v-if="editable"
      :size="20"
      class="-ml-1 shrink-0 text-on-ghost-muted"
      aria-hidden="true"
    />
  </BaseList>
</template>
