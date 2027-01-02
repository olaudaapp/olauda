<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RadioOption } from '@/common/components/BaseRadioGroup.vue';
import { DeleteIcon } from '@/common/icons';
import type { ComponentRootRef } from '@/common/types';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { clamp } from '@/common/utils/clamp';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import {
  CUSTOM_LESSON_OPTION,
  useLessonSubjects,
} from '@/modules/groups/composables/useLessonSubjects';
import type { EditableScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import type { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import {
  CUSTOM_SUBJECT_OPTION,
  useSubjectNamePicker,
} from '@/modules/groups/composables/useSubjectNamePicker';
import type { LessonFormTarget } from '@/modules/groups/types';
import { lessonsAt } from '@/modules/groups/utils/draftLessons';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import type { AbWeek, Lesson } from '@/modules/schedule/types';
import { AB_WEEKS, freeAbWeek } from '@/modules/schedule/utils/abWeeks';
import { lessonLastSlot, periodsLabel } from '@/modules/schedule/utils/lesson';
import {
  formatMinuteRange,
  slotRangeMinutes,
} from '@/modules/schedule/utils/slotTimes';
import { SUBJECT_NAME_MAX_LENGTH } from '@/modules/courses/types';
import { useCourseTypeNames } from '@/modules/courses/composables/useCourseTypeNames';
import GroupSettingsScheduleSubjectMenu from './GroupSettingsScheduleSubjectMenu.vue';

/**
 * Fills in a lesson of a draft, which follows every change right away. A field
 * without a lesson takes the name of a subject the group does not have, and
 * becomes a lesson as soon as it has one.
 */
const props = defineProps<{
  /** What the form opens with; another target needs a form of its own. */
  target: LessonFormTarget;
  draft: EditableScheduleDraft;
  subjectAdmin: ReturnType<typeof useSubjectAdmin>;
}>();

const emit = defineEmits<{
  /** The field became a lesson of the draft. */
  added: [id: string];
  remove: [id: string];
  /** A lesson at the same time was added, or has to be named, in a form of its own. */
  open: [target: LessonFormTarget];
}>();

const { t } = useI18n();
const { optionLabel } = useCourseTypeNames(useGroupPageId());

const { activeGroupType } = useGroups();
const { schedulesCoursesIndividually, formatDayName } = useScheduleDisplay();
const { subjects } = props.subjectAdmin;
const { lessons, config, abWeeks, editLesson, finishEdit } = props.draft;

const { day, slot } = props.target;
const lessonId = ref(props.target.id);
// The draft's own lesson, without what the schedule fills in to show it.
const opened: LessonFormTarget =
  lessons.value.find(({ id }) => id === props.target.id) ?? props.target;

const subjectOption = ref('');
const isCustomSubject = computed(
  () => subjectOption.value === CUSTOM_LESSON_OPTION,
);
const {
  options: subjectOptions,
  optionOf,
  newNameOf,
  subjectOf,
  fieldsOf,
} = useLessonSubjects(props.draft, props.subjectAdmin, {
  keepsDalton: opened.isDalton,
  isBeingNamed: ({ id }) => id === lessonId.value && isCustomSubject.value,
});
subjectOption.value = opened.id ? optionOf(opened) : CUSTOM_LESSON_OPTION;

const courseId = ref(opened.courseId ?? '');
const room = ref(opened.room ?? '');
const enteredDuration = ref(opened.duration ?? 1);

/** A new lesson beside one of only A or only B weeks takes turns with it. */
const abWeek = ref<AbWeek | ''>(
  (opened.id
    ? opened.abWeek
    : freeAbWeek(lessonsAt(lessons.value, props.target))) ?? '',
);
const abWeekOptions = computed<RadioOption<AbWeek | ''>[]>(() => [
  { value: '', label: t('schedule.editor.fields.ab_week.every') },
  ...AB_WEEKS.map((week) => ({
    value: week,
    label: week,
    fullLabel: t(`schedule.lesson.only_in_ab_week.${week}`),
  })),
]);

const { customName, storedName, selection } =
  useSubjectNamePicker(activeGroupType);
selection.value = CUSTOM_SUBJECT_OPTION;

const selectedSubject = computed(() =>
  subjectOf(subjectOption.value, storedName.value),
);
const isNewSubject = computed(
  () =>
    !selectedSubject.value &&
    !!newNameOf(subjectOption.value, storedName.value),
);

// A subject added meanwhile, by saving or by someone else, is the group's own.
watch(selectedSubject, (subject) => {
  if (subject && !isCustomSubject.value) subjectOption.value = subject.id;
});

/** Those of the subject, and one deleted since for the lesson that had it. */
const courses = computed(() => {
  const existing = selectedSubject.value?.courses ?? [];
  const isDeleted =
    !!opened.courseId &&
    subjectOption.value === optionOf(opened) &&
    !existing.some(({ id }) => id === opened.courseId);
  return isDeleted
    ? [...existing, { id: opened.courseId!, name: opened.courseName ?? '' }]
    : existing;
});
const courseOptions = computed(() => [
  { label: t('schedule.editor.fields.course.none'), value: '' },
  ...courses.value.map((course) => ({
    label: optionLabel(course),
    value: course.id,
  })),
]);

// The course field stays visible for a lesson that still carries one after the
// group switched back to regular, so it can be cleared there too.
const showsCourse = computed(
  () =>
    (schedulesCoursesIndividually.value || !!courseId.value) &&
    courses.value.length > 0,
);

// An edited lesson opened before the subjects arrived gets its subject once they do.
watch(subjects, () => {
  if (!subjectOption.value) subjectOption.value = optionOf(opened);
});

/** The most periods the lesson can last until the day's last one. */
const maxDuration = computed(() =>
  Math.max(1, config.value.totalSlots - slot + 1),
);
const duration = computed({
  get: () => clamp(enteredDuration.value, 1, maxDuration.value),
  set: (periods) => (enteredDuration.value = periods),
});

/** The lesson as filled in, once it has a subject. */
const entered = computed<Omit<Lesson, 'id'> | null>(() => {
  const subjectFields = fieldsOf(subjectOption.value, {
    typedName: storedName.value,
    // A course of another subject does not stay when the subject changes.
    course: courses.value.find(({ id }) => id === courseId.value),
  });
  return (
    subjectFields && {
      day,
      slot,
      duration: duration.value,
      room: room.value.trim() || null,
      ...subjectFields,
      abWeek: abWeek.value || null,
    }
  );
});

watch(entered, (lesson) => {
  if (!lesson) return;
  const isNew = !lessonId.value;
  lessonId.value = editLesson(lesson, lessonId.value);
  if (isNew) emit('added', lessonId.value);
});

onBeforeUnmount(finishEdit);

const lastSlot = computed(() =>
  lessonLastSlot({ slot, duration: duration.value }),
);
const place = computed(() => {
  const range = { firstSlot: slot, lastSlot: lastSlot.value };
  return `${formatDayName(day)}, ${periodsLabel(range, t)}`;
});
const time = computed(() =>
  formatMinuteRange(slotRangeMinutes(config.value, day, slot, lastSlot.value)),
);

const parallelButton = useTemplateRef<ComponentRootRef>('parallelButton');
const isAddingParallel = ref(false);
const { handlers: parallelTrigger } = useMenuTrigger(isAddingParallel, () => {
  isAddingParallel.value = !isAddingParallel.value;
});

function openParallel(id?: string) {
  isAddingParallel.value = false;
  const added = lessons.value.find((lesson) => lesson.id === id);
  emit('open', added ?? { day, slot, duration: duration.value });
}

const rootEl = useTemplateRef('rootEl');
defineExpose({
  /** Puts the keyboard into the first field. */
  focus: () =>
    rootEl.value
      ?.querySelector<HTMLElement>(isCustomSubject.value ? 'input' : 'button')
      ?.focus({ preventScroll: true }),
});
</script>

<template>
  <div ref="rootEl" class="flex flex-col gap-4">
    <div>
      <h3>{{ place }}</h3>
      <BaseNumericText :value="time" class="type-secondary" />
    </div>

    <BaseFormGroup
      id="lesson-subject-select"
      :label="t('schedule.editor.fields.subject.label')"
      :hint="
        isNewSubject ? t('schedule.editor.fields.subject.hint') : undefined
      "
    >
      <BaseSelect
        id="lesson-subject-select"
        v-model="subjectOption"
        :options="subjectOptions"
      />
    </BaseFormGroup>

    <BaseFormGroup
      v-if="isCustomSubject"
      id="lesson-custom-subject-input"
      :label="t('courses.subject.custom_name')"
      required
    >
      <BaseInput
        id="lesson-custom-subject-input"
        v-model="customName"
        :maxlength="SUBJECT_NAME_MAX_LENGTH"
      />
    </BaseFormGroup>

    <BaseFormGroup
      v-if="showsCourse"
      id="lesson-course-select"
      :label="t('schedule.editor.fields.course.label')"
    >
      <BaseSelect
        id="lesson-course-select"
        v-model="courseId"
        :options="courseOptions"
      />
    </BaseFormGroup>

    <BaseFormGroup
      id="lesson-room-input"
      :label="t('schedule.editor.fields.room.label')"
    >
      <BaseInput
        id="lesson-room-input"
        v-model="room"
        :placeholder="t('schedule.editor.fields.room.placeholder')"
      />
    </BaseFormGroup>

    <BaseRadioGroup
      v-if="abWeeks"
      v-model="abWeek"
      :options="abWeekOptions"
      :label="t('schedule.editor.fields.ab_week.label')"
    />

    <div class="flex items-center justify-between gap-3">
      <span class="type-secondary">{{
        t('schedule.editor.fields.duration')
      }}</span>
      <span class="flex items-center gap-3">
        <BaseNumericText
          :value="duration"
          class="font-semibold text-on-ghost"
          aria-live="polite"
        />
        <BaseStepper
          v-model="duration"
          :min="1"
          :max="maxDuration"
          :step="1"
          :aria-label="t('schedule.editor.fields.duration')"
          :decrement-label="t('schedule.actions.fewer_periods')"
          :increment-label="t('schedule.actions.more_periods')"
        />
      </span>
    </div>

    <div v-if="lessonId" class="mt-2 flex gap-2">
      <BaseButton
        ref="parallelButton"
        class="min-w-0 grow px-3!"
        surface
        aria-haspopup="menu"
        :aria-expanded="isAddingParallel"
        v-on="parallelTrigger"
      >
        {{ t('schedule.actions.add_parallel_lesson') }}
      </BaseButton>
      <BaseIconButton
        variant="danger"
        :label="t('common.actions.delete')"
        :icon="DeleteIcon"
        @click="emit('remove', lessonId)"
      />
    </div>

    <GroupSettingsScheduleSubjectMenu
      :field="isAddingParallel ? { day, slot } : null"
      :duration="duration"
      :anchor="parallelButton?.$el ?? null"
      below
      :draft="draft"
      :subject-admin="subjectAdmin"
      @added="openParallel"
      @name="openParallel()"
      @close="isAddingParallel = false"
    />
  </div>
</template>
