<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { Library, Plus, Trash2 } from '@lucide/vue';
import type { RadioOption } from '@/common/components/BaseRadioGroup.vue';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { clamp } from '@/common/utils/clamp';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { EditableScheduleDraft } from '@/modules/groups/composables/useScheduleDraft';
import type { useSubjectAdmin } from '@/modules/groups/composables/useSubjectAdmin';
import {
  CUSTOM_SUBJECT_OPTION,
  useSubjectNamePicker,
} from '@/modules/groups/composables/useSubjectNamePicker';
import type { LessonFormTarget } from '@/modules/groups/types';
import { missingSubjectNames } from '@/modules/groups/utils/draftLessons';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import type { AbWeek, Lesson } from '@/modules/schedule/types';
import { AB_WEEKS, freeAbWeek } from '@/modules/schedule/utils/abWeeks';
import {
  findLessonSubject,
  lessonLastSlot,
  periodsLabel,
} from '@/modules/schedule/utils/lesson';
import {
  formatMinuteRange,
  slotRangeMinutes,
} from '@/modules/schedule/utils/slotTimes';
import {
  DALTON_SUBJECT_KEY,
  SUBJECT_NAME_MAX_LENGTH,
} from '@/modules/courses/types';
import { useCourseTypeNames } from '@/modules/courses/composables/useCourseTypeNames';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';

// Dalton has no subject row and a new subject none yet, so the form tells them
// apart by values no subject id can take.
const DALTON_LESSON_OPTION = '__dalton__';
const CUSTOM_OPTION = '__custom__';
const NEW_SUBJECT_PREFIX = 'new:';

/**
 * Fills in a lesson of a draft, which follows every change right away. An empty
 * field becomes a lesson as soon as it has a subject.
 */
const props = defineProps<{
  /** What the form opens with; another target needs a form of its own. */
  target: LessonFormTarget;
  draft: EditableScheduleDraft;
  subjectAdmin: ReturnType<typeof useSubjectAdmin>;
}>();

const emit = defineEmits<{
  /** The empty field became a lesson of the draft. */
  added: [id: string];
  remove: [id: string];
  /** Another lesson is to be added at the same time. */
  addParallel: [field: LessonFormTarget];
}>();

const i18n = useI18n();
const { t, locale } = i18n;
const isMobile = useIsMobileViewport();
const te = i18n.te.bind(i18n);
const { optionLabel } = useCourseTypeNames(useGroupPageId());

const { activeGroupDaltonEnabled, activeGroupType } = useGroups();
const { schedulesCoursesIndividually, formatDayName } = useScheduleDisplay();
const { subjects, canEditSubjects } = props.subjectAdmin;
const { lessons, config, abWeeks, editLesson, finishEdit } = props.draft;

const { day, slot } = props.target;
const lessonId = ref(props.target.id);
// The draft's own lesson, without what the schedule fills in to show it.
const opened: LessonFormTarget =
  lessons.value.find(({ id }) => id === props.target.id) ?? props.target;

function subjectOptionOf(lesson: LessonFormTarget): string {
  if (lesson.isDalton) return DALTON_LESSON_OPTION;
  if (!lesson.subjectId && lesson.subjectName) {
    return `${NEW_SUBJECT_PREFIX}${lesson.subjectName}`;
  }
  return findLessonSubject(lesson, subjects.value)?.id ?? '';
}

const subjectOption = ref(subjectOptionOf(opened));
const courseId = ref(opened.courseId ?? '');
const room = ref(opened.room ?? '');
const enteredDuration = ref(opened.duration ?? 1);

/** A new lesson beside one of only A or only B weeks takes turns with it. */
const lessonsAlongside = lessons.value.filter(
  (other) =>
    other.day === day && other.slot <= slot && slot <= lessonLastSlot(other),
);
const abWeek = ref<AbWeek | ''>(
  (opened.id ? opened.abWeek : freeAbWeek(lessonsAlongside)) ?? '',
);
const abWeekOptions = computed<RadioOption<AbWeek | ''>[]>(() => [
  { value: '', label: t('schedule.editor.fields.ab_week.every') },
  ...AB_WEEKS.map((week) => ({
    value: week,
    label: week,
    fullLabel: t(`schedule.lesson.only_in_ab_week.${week}`),
  })),
]);

/** Lists the subjects a group can add and resolves the name of its own one. */
const newSubject = useSubjectNamePicker(activeGroupType);
newSubject.selection.value = CUSTOM_SUBJECT_OPTION;

const isCustomSubject = computed(() => subjectOption.value === CUSTOM_OPTION);
/** The chosen subject the group does not have yet, added once the draft is saved. */
const newSubjectName = computed(() => {
  if (isCustomSubject.value) return newSubject.storedName.value;
  return subjectOption.value.startsWith(NEW_SUBJECT_PREFIX)
    ? subjectOption.value.slice(NEW_SUBJECT_PREFIX.length)
    : '';
});

const selectedSubject = computed(() =>
  subjects.value.find(
    ({ id, name }) =>
      id === subjectOption.value ||
      name.toLowerCase() === newSubjectName.value.toLowerCase(),
  ),
);

// A subject added meanwhile, by saving or by someone else, is the group's own.
watch(selectedSubject, (subject) => {
  if (subject && subjectOption.value.startsWith(NEW_SUBJECT_PREFIX)) {
    subjectOption.value = subject.id;
  }
});

const byLabel = (a: { label: string }, b: { label: string }) =>
  a.label.localeCompare(b.label, locale.value);

const newSubjectOptions = computed(() => {
  if (!canEditSubjects.value) return [];
  const taken = new Set(subjects.value.map(({ name }) => name));
  // Tells them apart from the group's own, which a group without any needs not.
  const hint = taken.size ? t('schedule.editor.fields.subject.new') : undefined;

  // Other lessons of the draft can name subjects that are not built in; a name
  // still being typed here is none to choose yet.
  const named = missingSubjectNames(
    lessons.value.filter(
      ({ id }) => id !== lessonId.value || !isCustomSubject.value,
    ),
    subjects.value,
  );
  const labels = new Map([
    ...named.map((name) => [name, subjectLabel(name, t, te)] as const),
    ...newSubject.options.value
      .filter(({ value }) => value !== CUSTOM_SUBJECT_OPTION)
      .map(({ value, label }) => [value, label] as const),
  ]);
  return [
    ...[...labels]
      .filter(([name]) => !taken.has(name))
      .map(([name, label]) => ({
        label,
        value: `${NEW_SUBJECT_PREFIX}${name}`,
        hint,
      }))
      .sort(byLabel),
    { label: t('common.select.other'), value: CUSTOM_OPTION },
  ];
});

const subjectOptions = computed(() => {
  const own = subjects.value.map((subject) => ({
    label: subjectLabel(subject.name, t, te),
    value: subject.id,
  }));
  if (activeGroupDaltonEnabled.value || opened.isDalton) {
    own.push({
      label: t(`courses.subjects.${DALTON_SUBJECT_KEY}`),
      value: DALTON_LESSON_OPTION,
    });
  }
  return [...own.sort(byLabel), ...newSubjectOptions.value];
});

/** Those of the subject, and one deleted since for the lesson that had it. */
const courses = computed(() => {
  const existing = selectedSubject.value?.courses ?? [];
  const isDeleted =
    !!opened.courseId &&
    subjectOption.value === subjectOptionOf(opened) &&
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
  if (!subjectOption.value) subjectOption.value = subjectOptionOf(opened);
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
  const isDalton = subjectOption.value === DALTON_LESSON_OPTION;
  const subject = selectedSubject.value;
  const subjectName = subject?.name ?? newSubjectName.value;
  if (!isDalton && !subjectName) return null;

  // A course of another subject does not stay when the subject changes.
  const course = courses.value.find(({ id }) => id === courseId.value);
  return {
    day,
    slot,
    duration: duration.value,
    room: room.value.trim() || null,
    subjectId: isDalton ? null : (subject?.id ?? null),
    subjectName: isDalton ? null : subjectName,
    courseId: isDalton ? null : (course?.id ?? null),
    courseName: isDalton ? null : (course?.name ?? null),
    isDalton,
    abWeek: abWeek.value || null,
  };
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

const rootEl = useTemplateRef('rootEl');
defineExpose({
  focus: () =>
    rootEl.value?.querySelector('button')?.focus({ preventScroll: true }),
});
</script>

<template>
  <div ref="rootEl" class="flex flex-col gap-4">
    <div>
      <h3>{{ place }}</h3>
      <BaseNumericText :value="time" class="type-secondary" />
    </div>

    <BaseEmptyState
      v-if="subjectOptions.length === 0"
      :message="t('schedule.editor.no_subjects.description')"
      :icon="Library"
    >
      {{ t('schedule.editor.no_subjects.title') }}
    </BaseEmptyState>

    <template v-else>
      <BaseFormGroup
        id="lesson-subject-select"
        :label="t('schedule.editor.fields.subject.label')"
        :hint="
          newSubjectName && !selectedSubject
            ? t('schedule.editor.fields.subject.hint')
            : undefined
        "
        required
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
          v-model="newSubject.customName.value"
          :maxlength="SUBJECT_NAME_MAX_LENGTH"
        />
      </BaseFormGroup>

      <BaseFormGroup
        v-if="showsCourse"
        id="lesson-course-select"
        :label="t('schedule.editor.fields.course.label')"
        :hint="t('schedule.editor.fields.course.hint')"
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
    </template>

    <div
      v-if="lessonId"
      class="flex flex-col items-start gap-2 border-t border-ghost-border pt-4 md:gap-0 md:pt-3 md:-mb-1"
    >
      <BaseButton
        form
        class="md:-ml-3"
        :surface="isMobile"
        :icon="Plus"
        @click="emit('addParallel', { day, slot })"
      >
        {{ t('schedule.actions.add_parallel_lesson') }}
      </BaseButton>
      <BaseButton
        form
        variant="danger"
        class="md:mt-2"
        :icon="Trash2"
        @click="lessonId && emit('remove', lessonId)"
      >
        {{ t('schedule.actions.delete_lesson') }}
      </BaseButton>
    </div>
  </div>
</template>
