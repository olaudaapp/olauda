<script setup lang="ts">
import { computed, toRef, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMenuPosition } from '@/common/composables/useMenuPosition';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { SubjectIcon } from '@/common/icons';
import { useCourseTypeNames } from '@/modules/courses/composables/useCourseTypeNames';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import {
  CUSTOM_LESSON_OPTION,
  useLessonSubjects,
  type LessonSubjectOption,
} from '@/modules/groups/composables/useLessonSubjects';
import type { EditableScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import type { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import type { LessonField } from '@/modules/groups/types';
import { lessonsAt } from '@/modules/groups/utils/draftLessons';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import type { ScheduleCourse } from '@/modules/schedule/types';
import { freeAbWeek } from '@/modules/schedule/utils/abWeeks';
import { periodsLabel } from '@/modules/schedule/utils/lesson';

/**
 * The subjects of a new lesson, right where it is added. Picking one adds the
 * lesson to the draft. Where courses are scheduled on their own, they are
 * picked below their subject.
 */
const props = defineProps<{
  /** Where the lesson goes; null while the menu is closed. */
  field: LessonField | null;
  /** How many periods it lasts, as long as one it runs parallel to. */
  duration?: number;
  /** What the menu opens at. */
  anchor: HTMLElement | null;
  /** Opens below a button rather than beside a field. */
  below?: boolean;
  draft: EditableScheduleDraft;
  subjectAdmin: ReturnType<typeof useSubjectAdmin>;
}>();

const emit = defineEmits<{
  added: [id: string];
  /** The subject is not among them and has to be named first. */
  name: [];
  close: [];
}>();

const { t } = useI18n();
const isMobile = useIsMobileViewport();
const { optionLabel } = useCourseTypeNames(useGroupPageId());
const { schedulesCoursesIndividually, formatDayName } = useScheduleDisplay();
const { options, fieldsOf } = useLessonSubjects(
  props.draft,
  props.subjectAdmin,
);

const coursesOf = ({ subject }: LessonSubjectOption) =>
  schedulesCoursesIndividually.value ? (subject?.courses ?? []) : [];

const title = computed(() => {
  if (!props.field) return undefined;
  const { day, slot } = props.field;
  const period = periodsLabel({ firstSlot: slot, lastSlot: slot }, t);
  return `${formatDayName(day)}, ${period}`;
});

function pick({ value }: LessonSubjectOption, course?: ScheduleCourse) {
  const { field, duration = 1, draft } = props;
  const subjectFields = fieldsOf(value, { course });
  if (!field || !subjectFields) {
    if (value === CUSTOM_LESSON_OPTION) emit('name');
    return;
  }
  const id = draft.addLesson({
    ...field,
    ...subjectFields,
    duration,
    room: null,
    // Beside one of only A or only B weeks, it takes turns with it.
    abWeek: freeAbWeek(lessonsAt(draft.lessons.value, field)),
  });
  emit('added', id);
}

const menu = useTemplateRef<{ menuEl: HTMLElement | null }>('menu');
const menuStyles = useMenuPosition(
  toRef(props, 'anchor'),
  computed(() => menu.value?.menuEl ?? null),
  props.below
    ? { placement: 'bottom-start', fallbackPlacements: ['top-start'] }
    : {
        placement: 'right-start',
        fallbackPlacements: ['left-start', 'bottom', 'top'],
        offset: 8,
      },
);
</script>

<template>
  <Teleport to="body" :disabled="isMobile">
    <BaseMenu
      ref="menu"
      :open="!!field && !!anchor"
      :title="title"
      :style="menuStyles"
      class="w-60"
      @close="emit('close')"
      @click.stop
    >
      <template v-for="option in options" :key="option.value">
        <BaseSubmenu v-if="coursesOf(option).length" :label="option.label">
          <BaseMenuButton
            v-for="course in coursesOf(option)"
            :key="course.id"
            @click="pick(option, course)"
          >
            {{ optionLabel(course) }}
          </BaseMenuButton>
          <BaseMenuDivider />
          <BaseMenuButton @click="pick(option)">
            {{ t('schedule.editor.fields.course.none') }}
          </BaseMenuButton>
        </BaseSubmenu>
        <BaseMenuButton v-else @click="pick(option)">
          {{ option.label }}
          <template v-if="option.hint" #value>{{ option.hint }}</template>
        </BaseMenuButton>
      </template>
      <BaseEmptyState
        v-if="options.length === 0"
        :message="t('schedule.editor.no_subjects.description')"
        :icon="SubjectIcon"
      >
        {{ t('schedule.editor.no_subjects.title') }}
      </BaseEmptyState>
    </BaseMenu>
  </Teleport>
</template>
