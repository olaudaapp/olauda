<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { ApiError, apiErrorCode, apiErrorMessage } from '@/api/errors';
import type { CreateItemDto, UpdateItemDto } from '@/api/schema';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { haptic } from '@/common/utils/haptics';
import { addDays, isoDate, parseIsoDate } from '@/common/utils/isoDate';
import { focusWithKeyboard } from '@/common/utils/nativeKeyboard';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import CourseSubjectFields from '@/modules/courses/components/CourseSubjectFields.vue';
import { provideImpliedCourses } from '@/modules/courses/composables/useImpliedCourse';
import { useSubjectChoice } from '@/modules/courses/composables/useSubjectChoice';
import GroupSelect from '@/modules/groups/components/GroupSelect.vue';
import { useFileDraft } from '@/modules/groups/composables/useFileDraft';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useFormFiles } from '@/modules/tasks/composables/useFormFiles';
import { useTaskFileUpload } from '@/modules/tasks/composables/useTaskFileUpload';
import { useTaskFormTiming } from '@/modules/tasks/composables/useTaskFormTiming';
import { useTaskPermissions } from '@/modules/tasks/composables/useTaskPermissions';
import type {
  ExistingTasks,
  Task,
  TaskCategory,
  TaskPrefill,
  TaskType,
} from '@/modules/tasks/types';
import { taskRoute } from '@/modules/tasks/utils/routes';
import {
  hasUnsavedChoice,
  type TaskFormChoices,
} from '@/modules/tasks/utils/taskFormChoices';
import { taskKeys, uploadLimitsQuery } from '@/modules/tasks/utils/taskQueries';
import {
  EXAM_LENGTH_MAX_MINS,
  EXAM_LENGTH_STEP_MINS,
  timingPayload,
} from '@/modules/tasks/utils/taskTiming';
import {
  typeBelongsToCategory,
  typesForCategory,
} from '@/modules/tasks/utils/taskTypes';
import { useFormCancel } from '@/shell/composables/useFormCancel';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import TaskDueTimeSelect from './TaskDueTimeSelect.vue';
import TaskFormDuplicateModal from './TaskFormDuplicateModal.vue';
import TaskFormFiles from './TaskFormFiles.vue';

const TITLE_MAX_LENGTH = 60;
const DESCRIPTION_MAX_LENGTH = 1000;
/** How far from today a task can be due. */
const DAYS_BACK = 2;
const DAYS_AHEAD = 365;

const props = defineProps<{
  groupId: string;
  initialCategory?: TaskCategory;
  initial?: Task | null;
  /** Only for a new task. */
  prefill?: TaskPrefill;
  local?: boolean;
  open: boolean;
}>();
const emit = defineEmits<{ (e: 'cancel'): void; (e: 'success'): void }>();

// Read once: every opening mounts a new form.
const { initial, prefill = {} } = props;

const { t } = useI18n();
const isMobile = useIsMobileViewport();
const router = useRouter();

const { findGroup, timeZoneOf, userGroups } = useGroups();
const userStore = useUserStore();
const groupId = ref(props.groupId);
const permissions = useTaskPermissions(groupId);
// For the task a duplicate check shows, of the form's group.
provideImpliedCourses(groupId);
const daltonEnabled = computed(
  () => findGroup(groupId.value)?.daltonEnabled === true,
);

const categoryTabItems = computed(() => [
  { id: 'assignment', label: t('tasks.categories.assignment') },
  { id: 'exam', label: t('tasks.categories.exam') },
]);

const activeCategory = ref<TaskCategory>(
  initial ? initial.category : (props.initialCategory ?? 'assignment'),
);

const initialType: TaskType | null = initial
  ? (initial.type ?? null)
  : prefill.type &&
      typeBelongsToCategory(prefill.type, activeCategory.value) &&
      (prefill.type !== 'dalton' || daltonEnabled.value)
    ? prefill.type
    : null;
const selectedType = ref<TaskType | null>(initialType);

const availableTypes = computed<TaskType[]>(() =>
  typesForCategory(
    activeCategory.value,
    daltonEnabled.value || initial?.type === 'dalton',
  ),
);

function toggleType(type: TaskType) {
  selectedType.value = selectedType.value === type ? null : type;
}

watch(activeCategory, (category) => {
  if (
    selectedType.value &&
    !typeBelongsToCategory(selectedType.value, category)
  ) {
    selectedType.value = null;
  }
});

watch(daltonEnabled, (enabled) => {
  if (
    !enabled &&
    selectedType.value === 'dalton' &&
    initial?.type !== 'dalton'
  ) {
    selectedType.value = null;
  }
});

const isPrivate = ref(initial?.private ?? false);
const canChangePrivacy = computed(
  () => !initial || permissions.canChangePrivacy(initial),
);

const title = ref(initial?.title ?? prefill.title ?? '');
const description = ref(initial?.description || '');

const subject = useSubjectChoice({
  groupId,
  initial,
  prefill,
  onlyDalton: () => selectedType.value === 'dalton',
});
const { subjectSel, subjectOther, courseSel } = subject;

const choices = (): TaskFormChoices => ({
  type: selectedType.value,
  subject: subjectSel.value,
  course: courseSel.value,
});
const openedChoices: TaskFormChoices = {
  type: initialType,
  subject: subject.opened.subject,
  course: subject.opened.course,
};

/** The subject's lessons tell when the task is likely due; a typed name has none. */
const timingSubject = computed(() =>
  subject.selectedSubject.value
    ? {
        subjectId: subject.selectedSubject.value.id,
        courseId: subject.needsCourse.value ? courseSel.value || null : null,
      }
    : null,
);

const now = new Date();
const initialDueKey = initial ? isoDate(new Date(initial.dueDate)) : null;

const timing = useTaskFormTiming({
  groupId,
  category: activeCategory,
  type: selectedType,
  subject: timingSubject,
  initialDate: initialDueKey ?? prefill.dueDate ?? isoDate(now),
  dateGiven: !!initial || !!prefill.dueDate,
  initial: initial ?? prefill,
  now,
});
const {
  date,
  dueDate,
  latestDate,
  lessonSlot,
  timeChoice,
  periods,
  isExam,
  canHaveIndividualDates,
  individualDatesOn,
  hasIndividualDates,
  individualDatesInLessons,
  lengthMins,
} = timing;
const dueDateUnchanged = computed(() => dueDate.value === initialDueKey);

/** Superadmins can backdate or schedule tasks freely. */
const dateLimits = computed<{ min?: string; max?: string }>(() =>
  userStore.isSuperadmin
    ? {}
    : {
        min: isoDate(addDays(now, -DAYS_BACK)),
        max: isoDate(addDays(now, DAYS_AHEAD)),
      },
);

const draft = useFileDraft(
  !!initial,
  groupId,
  () => activeCategory.value,
  {
    title,
    subject: subjectSel,
    course: courseSel,
    selectedType,
    ...timing.draftFields,
  },
  (suggestion, untouched) => {
    const { type } = suggestion;
    if (
      type &&
      availableTypes.value.includes(type) &&
      (type !== 'dalton' || subject.fitsDalton.value) &&
      untouched('selectedType') &&
      !selectedType.value
    ) {
      selectedType.value = type;
    }
    timing.applyDraft(suggestion, untouched);
  },
);

const fileUpload = useTaskFileUpload(groupId);
const files = useFormFiles({
  initial,
  permissions,
  draft,
  upload: {
    ...fileUpload,
    uploadFiles: (selected, target) =>
      fileUpload.uploadFiles(selected, {
        ...target,
        category: activeCategory.value,
      }),
  },
});
const {
  formFiles,
  uploading: filesUploading,
  isDragOver: isDragging,
  dropHandlers,
} = files;

const { data: uploadLimits } = useQuery(uploadLimitsQuery());

/** Switching a new task to a category with a smaller quota can leave too many files. */
const fileQuotaError = computed(() => {
  if (userStore.isSuperadmin) return '';
  const max = uploadLimits.value?.attachmentsPerTask.find(
    (quota) => quota.category === activeCategory.value,
  )?.perUploader;
  if (initial || max === undefined) return '';
  return formFiles.value.length > max
    ? t('tasks.errors.category_quota_exceeded', { max })
    : '';
});

/** Only worth showing when the user could mean more than one group. */
const canChooseGroup = computed(
  () =>
    userGroups.value.length > 1 &&
    !props.local &&
    !initial &&
    !filesUploading.value &&
    !formFiles.value.length,
);

const titleError = ref('');
const descriptionError = ref('');
const dueDateError = ref('');
const latestDateError = ref('');

// A field's error goes as soon as the field is edited; submitting checks again.
const fieldsOfErrors = [
  [title, titleError],
  [description, descriptionError],
  [dueDate, dueDateError],
  [[dueDate, latestDate], latestDateError],
] as const;
for (const [field, error] of fieldsOfErrors) {
  watch(field, () => {
    error.value = '';
  });
}

function titleProblem(cleanTitle: string): string {
  if (!cleanTitle) return t('tasks.errors.title_missing');
  return cleanTitle.length > TITLE_MAX_LENGTH
    ? t('tasks.errors.title_too_long', { max: TITLE_MAX_LENGTH })
    : '';
}

function dueDateProblem(): string {
  // Old tasks stay editable: the allowed range only applies to a new date.
  if (dueDateUnchanged.value) return '';
  const { min, max } = dateLimits.value;
  if (min && dueDate.value < min) {
    return isExam.value
      ? t('tasks.errors.date_too_early')
      : t('tasks.errors.due_date_too_early');
  }
  if (max && dueDate.value > max) {
    return isExam.value
      ? t('tasks.errors.date_too_late')
      : t('tasks.errors.due_date_too_late');
  }
  return '';
}

function latestDateProblem(): string {
  const { due } = timing.timing.value;
  if (due.kind !== 'individual') return '';
  if (due.latest < due.earliest) {
    return t('tasks.errors.latest_date_too_early');
  }
  const { max } = dateLimits.value;
  return max && due.latest > max ? t('tasks.errors.date_too_late') : '';
}

/** What is saved, or null with the errors of what is wrong with it set. */
function validate() {
  const chosenSubject = subject.validSubject(
    t('tasks.errors.custom_subject_missing'),
  );
  const cleanTitle = title.value.trim();
  const cleanDescription = description.value.trim();

  titleError.value = titleProblem(cleanTitle);
  descriptionError.value =
    cleanDescription.length > DESCRIPTION_MAX_LENGTH
      ? t('tasks.errors.description_too_long', { max: DESCRIPTION_MAX_LENGTH })
      : '';
  dueDateError.value = dueDateProblem();
  latestDateError.value = latestDateProblem();

  const hasErrors = [
    titleError,
    descriptionError,
    dueDateError,
    latestDateError,
    fileQuotaError,
  ].some((error) => error.value);
  if (hasErrors || !chosenSubject) return null;

  return {
    title: cleanTitle,
    subject: chosenSubject,
    description: cleanDescription,
    type: selectedType.value,
    ...timingPayload(timing.timing.value),
  };
}

const queryClient = useQueryClient();
// The task can show in any list of the group, and the opened one as well.
const reloadTasks = () =>
  void queryClient.invalidateQueries({
    queryKey: taskKeys.all(groupId.value),
  });

const createTask = useMutation({
  mutationFn: (body: CreateItemDto) =>
    unwrap(
      api.POST('/groups/{group_id}/items', {
        params: { path: { group_id: groupId.value } },
        body,
      }),
    ),
  onSuccess: reloadTasks,
});

const saveTask = useMutation({
  mutationFn: ({ id, body }: { id: string; body: UpdateItemDto }) =>
    unwrap(
      api.PATCH('/groups/{group_id}/items/{id}', {
        params: { path: { group_id: groupId.value, id } },
        body,
      }),
    ),
  onSuccess: reloadTasks,
});

const submitting = ref(false);
const submitError = ref('');

/** The version saving replaces: the one opened, or a newer one the user agreed to. */
let replacedRevision = initial?.revision;
const confirmModal = useConfirmModal();

/** Whether to replace what someone else, or the user elsewhere, saved meanwhile. */
function confirmReplace({ editors: [latest] }: Task): Promise<boolean> {
  const name = latest?.id === userStore.user?.id ? null : latest?.name;
  return confirmModal.ask({
    title: t('tasks.confirm_replace.title'),
    content: name
      ? t('tasks.confirm_replace.description_by_member', { name })
      : t('tasks.confirm_replace.description'),
    submitText: t('common.actions.save'),
    danger: true,
  });
}

/** What the task is held back for. */
const existingTasks = shallowRef<ExistingTasks | null>(null);
const showsExisting = ref(false);

const UNCONFIRMED = { duplicate: false, examConflict: false };
/** What to add the task in spite of, as long as it stays the same. */
const confirmed = ref(UNCONFIRMED);
watch(
  [
    groupId,
    activeCategory,
    selectedType,
    subjectSel,
    subjectOther,
    courseSel,
    dueDate,
  ],
  () => {
    confirmed.value = UNCONFIRMED;
  },
);

async function submit() {
  if (filesUploading.value) return;
  submitError.value = '';
  const task = validate();
  if (!task) {
    haptic('error');
    return;
  }

  // Read as a local day, which `new Date` would take for midnight in UTC.
  const dueAt = parseIsoDate(dueDate.value);
  dueAt.setHours(23, 59, 0, 0);

  submitting.value = true;
  try {
    const inSpiteOf = {
      confirmDuplicate: confirmed.value.duplicate,
      confirmExamConflict: confirmed.value.examConflict,
    };
    if (initial) {
      await saveTask.mutateAsync({
        id: initial.id,
        body: {
          ...task,
          ...(dueDateUnchanged.value ? {} : { dueDate: dueAt.toISOString() }),
          ...(isPrivate.value === initial.private
            ? {}
            : { private: isPrivate.value, ...inSpiteOf }),
          revision: replacedRevision,
        },
      });
    } else {
      await createTask.mutateAsync({
        ...task,
        private: isPrivate.value,
        dueDate: dueAt.toISOString(),
        category: activeCategory.value,
        // An existing task's files are changed through their own endpoints.
        attachmentIds: formFiles.value.map((file) => file.id),
        ...inSpiteOf,
      });
    }

    emit('success');
  } catch (e: unknown) {
    const existing = existingTasksOf(e);
    if (existing) {
      existingTasks.value = existing;
      showsExisting.value = true;
      return;
    }
    const newer = newerVersionOf(e);
    if (newer) {
      // Saved elsewhere, it is not in the lists yet either.
      reloadTasks();
      if (!(await confirmReplace(newer))) return;
      replacedRevision = newer.revision;
      return await submit();
    }
    // An upload left in the form past its claim window has to be added
    // again.
    submitError.value =
      apiErrorCode(e) === 'UPLOAD_UNAVAILABLE'
        ? t('tasks.errors.upload_unavailable')
        : apiErrorMessage(e, t('tasks.errors.save'));
  } finally {
    submitting.value = false;
  }
}

/** What adding the task to the group asks the user to look at before going on. */
function existingTasksOf(e: unknown): ExistingTasks | null {
  if (!(e instanceof ApiError)) return null;
  if (e.code === 'DUPLICATE_ITEM' && e.body?.duplicate) {
    return { tasks: [e.body.duplicate], isExamConflict: false };
  }
  if (e.code === 'EXAM_CONFLICT' && e.body?.conflict) {
    const { conflict, otherConflicts } = e.body;
    return {
      tasks: [conflict, ...(otherConflicts ?? [])],
      isExamConflict: true,
    };
  }
  return null;
}

/** The edited task as it is now, when saving was refused for having changed. */
const newerVersionOf = (e: unknown): Task | null | undefined =>
  e instanceof ApiError && e.code === 'EDIT_CONFLICT' ? e.body?.current : null;

async function addAnyway() {
  confirmed.value = existingTasks.value?.isExamConflict
    ? { ...confirmed.value, examConflict: true }
    : { ...confirmed.value, duplicate: true };
  showsExisting.value = false;
  await submit();
}

function viewExisting() {
  if (!existingTasks.value) return;
  const [task] = existingTasks.value.tasks;
  showsExisting.value = false;
  emit('cancel');
  void router.push(taskRoute(groupId.value, task.id));
}

/** What would be lost on closing: text, choices, and a new task's files. */
const hasUnsavedInput = computed(
  () =>
    title.value !== (initial?.title || '') ||
    description.value !== (initial?.description || '') ||
    subjectOther.value !== subject.opened.name ||
    hasUnsavedChoice(choices(), openedChoices, {
      isNew: !initial,
      ownCourse: subject.ownCourseId.value,
    }) ||
    timing.isChanged.value ||
    isPrivate.value !== (initial?.private ?? false) ||
    (!initial && (formFiles.value.length > 0 || filesUploading.value)),
);
const requestCancel = useFormCancel(hasUnsavedInput, () => emit('cancel'));

const titleInputRef = ref<{ focus: () => void } | null>(null);
onMounted(() => {
  if (prefill.sharedFiles) void files.addFiles(prefill.sharedFiles);
  else if (prefill.focusTitle) focusWithKeyboard(titleInputRef.value);
  else if (initial) titleInputRef.value?.focus();
});

const formTitle = computed(() =>
  initial ? t('tasks.form.edit') : t('tasks.form.new'),
);
const dateLabel = computed(() => {
  if (hasIndividualDates.value) return t('tasks.fields.earliest_date');
  return isExam.value ? t('tasks.fields.date') : t('tasks.fields.due_date');
});
</script>

<template>
  <BaseModal
    :title="formTitle"
    :submit-text="
      initial ? t('common.actions.save') : t('common.actions.create')
    "
    :open="open"
    :submit="submit"
    :requirement="!filesUploading"
    :error="submitError"
    :loading="submitting"
    header-actions
    sheet
    :asks-before-cancel="hasUnsavedInput"
    class="outline-2 transition-[outline-color] duration-focus ease-focus"
    :class="isDragging ? 'outline-accent' : 'outline-transparent'"
    v-on="dropHandlers"
    @cancel="requestCancel"
  >
    <template #title>
      <span class="flex items-center gap-2 min-w-0">
        <span class="shrink-0">{{ formTitle }}</span>
        <GroupSelect
          v-if="canChooseGroup"
          v-model="groupId"
          permission="create_items"
        />
      </span>
    </template>

    <template #toolbar>
      <!-- A task keeps its category, so there is nothing to choose. -->
      <h3 v-if="initial">{{ formTitle }}</h3>
      <!-- Backed like the buttons beside them, as tabs are translucent too. -->
      <BaseTabs
        v-else
        :items="categoryTabItems"
        :active-id="activeCategory"
        :label="t('tasks.fields.category')"
        class="rounded-full bg-canvas"
        @change="activeCategory = $event as TaskCategory"
      />
    </template>

    <template #content>
      <!-- Positioned against the dialog, so it lines the whole card. -->
      <BaseDropOverlay :active="isDragging" class="z-40 rounded-2xl" />

      <BaseFormGroup
        v-if="isMobile && canChooseGroup"
        id="group"
        :label="t('groups.group')"
      >
        <GroupSelect
          id="group"
          v-model="groupId"
          permission="create_items"
          field
        />
      </BaseFormGroup>

      <BaseFormGroup v-if="!initial && !isMobile" id="category">
        <BaseTabs
          :items="categoryTabItems"
          :active-id="activeCategory"
          :label="t('tasks.fields.category')"
          @change="activeCategory = $event as TaskCategory"
        />
      </BaseFormGroup>

      <TaskFormFiles :files="files" :error="fileQuotaError" />

      <BaseFormGroup id="type" :label="t('tasks.fields.type')">
        <div
          id="type"
          class="flex flex-wrap gap-2"
          role="group"
          :aria-label="t('tasks.fields.type')"
        >
          <BaseButton
            v-for="type in availableTypes"
            :key="type"
            size="sm"
            :pressed="selectedType === type"
            @click="toggleType(type)"
          >
            {{ t(`tasks.types.${type}`) }}
          </BaseButton>
        </div>
      </BaseFormGroup>

      <BaseFormGroup
        id="title"
        :label="t('tasks.fields.title')"
        required
        :error="titleError"
      >
        <BaseInput id="title" ref="titleInputRef" v-model="title" />
      </BaseFormGroup>

      <CourseSubjectFields id="subject" :choice="subject" />

      <template v-if="canHaveIndividualDates">
        <BaseSwitchRow
          v-model="individualDatesOn"
          :label="t('tasks.fields.individual_dates')"
        />
        <BaseSwitchRow
          v-if="hasIndividualDates"
          v-model="individualDatesInLessons"
          :label="t('tasks.fields.in_class')"
        />
      </template>

      <div class="field-row">
        <BaseFormGroup
          id="dueDate"
          :label="dateLabel"
          required
          :error="dueDateError"
        >
          <BaseDatePicker
            id="dueDate"
            v-model="date"
            :min="dateLimits.min"
            :max="dateLimits.max"
            shortcuts
          />
        </BaseFormGroup>

        <BaseFormGroup
          v-if="hasIndividualDates"
          id="latestDate"
          :label="t('tasks.fields.latest_date')"
          required
          :error="latestDateError"
        >
          <BaseDatePicker
            id="latestDate"
            v-model="latestDate"
            :min="date ?? dateLimits.min"
            :max="dateLimits.max"
            shortcuts
          />
        </BaseFormGroup>

        <BaseFormGroup v-else id="dueTime" :label="t('tasks.fields.time')">
          <TaskDueTimeSelect
            id="dueTime"
            v-model="timeChoice"
            :lesson-slot="lessonSlot"
            :periods="periods"
            :exam="isExam"
          />
        </BaseFormGroup>
      </div>

      <BaseFormGroup
        v-if="isExam"
        id="examLength"
        :label="t('tasks.fields.length')"
      >
        <BaseRulerInput
          id="examLength"
          v-model="lengthMins"
          :step="EXAM_LENGTH_STEP_MINS"
          :max="EXAM_LENGTH_MAX_MINS"
          :label-every="6"
          :unit="t('common.units.minutes')"
          :empty-text="t('tasks.timing.options.no_length')"
        />
      </BaseFormGroup>

      <BaseFormGroup
        id="description"
        :label="t('tasks.fields.description')"
        :error="descriptionError"
      >
        <BaseMarkdownTextarea
          id="description"
          v-model="description"
          rows="4"
          max-rows="8"
        />
      </BaseFormGroup>

      <BaseSwitchRow
        v-if="isMobile && canChangePrivacy"
        v-model="isPrivate"
        :label="t('tasks.fields.private')"
      />
    </template>

    <!-- A row of its own would push the buttons out of view on a laptop. -->
    <template v-if="!isMobile && canChangePrivacy" #secondary-action>
      <BaseSwitchRow
        v-model="isPrivate"
        :label="t('tasks.fields.private')"
        inline
        class="mr-auto"
      />
    </template>
  </BaseModal>

  <TaskFormDuplicateModal
    :open="showsExisting"
    :existing="existingTasks"
    :time-zone="timeZoneOf(groupId)"
    :is-new="!initial"
    :loading="submitting"
    @view="viewExisting"
    @add-anyway="addAnyway"
    @cancel="showsExisting = false"
  />
</template>
