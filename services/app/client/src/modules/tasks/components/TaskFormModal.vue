<script setup lang="ts">
import { useFileDraft } from '@/modules/groups/composables/useFileDraft';
import { onMounted, ref, watch, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type {
  CreateItemDto,
  ItemSubjectDto,
  UpdateItemDto,
} from '@/api/schema';
import type {
  Task,
  TaskFile,
  TaskPrefill,
  TaskCategory,
  TaskType,
} from '@/modules/tasks/types';
import {
  typeBelongsToCategory,
  typesForCategory,
} from '@/modules/tasks/utils/taskTypes';
import { formatDueDate } from '@/modules/tasks/utils/dueDate';
import { taskKeys, uploadLimitsQuery } from '@/modules/tasks/utils/taskQueries';
import { taskRoute } from '@/modules/tasks/utils/routes';
import {
  hasUnsavedChoice,
  type TaskFormChoices,
} from '@/modules/tasks/utils/taskFormChoices';
import { useTaskFileUpload } from '@/modules/tasks/composables/useTaskFileUpload';
import { useFileDrop } from '@/modules/tasks/composables/useFileDrop';
import {
  chooseFiles,
  scanDocuments,
} from '@/modules/tasks/utils/acceptedFiles';
import { useTaskPermissions } from '@/modules/tasks/composables/useTaskPermissions';
import { useTaskFormTiming } from '@/modules/tasks/composables/useTaskFormTiming';
import {
  EXAM_LENGTHS_MINS,
  timingPayload,
} from '@/modules/tasks/utils/taskTiming';
import { parseIsoDate } from '@/modules/schedule/utils/weekday';
import { useI18n } from 'vue-i18n';
import {
  CUSTOM_SUBJECT_MAX_LENGTH,
  subjectNeedsCourseChoice,
} from '@/modules/courses/types';
import type { Subject } from '@/modules/courses/stores/useSubjectStore';
import { useEnrolledCourses } from '@/modules/courses/composables/useEnrolledCourses';
import { useGroupSubjects } from '@/modules/courses/composables/useGroupSubjects';
import {
  builtInSubjectKey,
  courseLabel,
  courseTypeHint,
  formatSubjectDisplay,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import { ApiError, apiErrorCode, apiErrorMessage } from '@/api/errors';
import { haptic } from '@/common/utils/haptics';
import { focusWithKeyboard } from '@/common/utils/nativeKeyboard';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import GroupSelect from '@/modules/groups/components/GroupSelect.vue';
import TaskDueTimeSelect from './TaskDueTimeSelect.vue';
import TaskFormFiles from './TaskFormFiles.vue';
import TaskMeta from './TaskMeta.vue';
import TaskPreview from './TaskPreview.vue';

const OTHER_SUBJECT = '__OTHER__';
const TITLE_MAX_LENGTH = 60;
const DESCRIPTION_MAX_LENGTH = 1000;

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

const i18n = useI18n();
const { t, locale } = i18n;
const te = i18n.te.bind(i18n);
const router = useRouter();

const { findGroup, timeZoneOf, userGroups } = useGroups();
const userStore = useUserStore();
const groupId = ref(props.groupId);
const subjectSource = useGroupSubjects(groupId);
const { enrolledCourseForSubjectId, userSubjectsFirst } = useEnrolledCourses(
  subjectSource.subjects,
);
const targetGroup = computed(() => findGroup(groupId.value));
const daltonEnabled = computed(() => targetGroup.value?.daltonEnabled === true);
/** Only worth showing when the user could mean more than one group. */
const canChooseGroup = computed(
  () =>
    userGroups.value.length > 1 &&
    !filesUploading.value &&
    !formFiles.value.length,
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

const {
  uploading: filesUploading,
  uploadError: fileUploadError,
  uploadFiles,
  removingId,
  removeAttachment,
} = useTaskFileUpload(groupId);
const { data: uploadLimits } = useQuery(uploadLimitsQuery());

/** The task's files, or the uploads a new task gets once it is created. */
const formFiles = ref<TaskFile[]>([...(initial?.attachments ?? [])]);

const { canAttachFiles, canDeleteFile } = useTaskPermissions(groupId);

/** Files of a new task are only local until it is created. */
const canRemoveFile = (file: TaskFile) =>
  !initial || ('createdBy' in file && canDeleteFile(initial, file));

// uploadFiles filters unsupported types and enforces the size and quota limits.
async function addFiles(files: File[]) {
  if (filesUploading.value || !files.length || !canAttachFiles.value) return;
  const added = await uploadFiles(files, {
    draft: draft.begin(),
    category: activeCategory.value,
    held: formFiles.value,
    taskId: initial?.id,
    onFileUpdated: (reverted) => {
      formFiles.value = formFiles.value.map((file) =>
        file.id === reverted.id ? reverted : file,
      );
    },
  });
  draft.finish(added.length);
  formFiles.value = [...formFiles.value, ...added];
}

const pickFiles = async () => addFiles(await chooseFiles());
const scanFiles = async () => addFiles(await scanDocuments());

/** An existing task loses the file at once; a new task's form just drops it. */
async function removeFile(file: TaskFile) {
  const removed = initial ? await removeAttachment(initial.id, file.id) : true;
  if (removed) {
    formFiles.value = formFiles.value.filter(({ id }) => id !== file.id);
  }
}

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

const { isDragOver: isDragging, handlers: dropHandlers } = useFileDrop(
  (files) => void addFiles(files),
  { enabled: canAttachFiles },
);

const title = ref(initial?.title ?? prefill.title ?? '');
/** A subject id, or {@link OTHER_SUBJECT} for a name typed in by hand. */
const subjectSel = ref(
  initial ? (initial.subjectId ?? OTHER_SUBJECT) : (prefill.subjectId ?? ''),
);
const initialSubjectOther =
  initial && !initial.subjectId ? initial.subjectName : '';
const subjectOther = ref(initialSubjectOther);
const description = ref(initial?.description || '');
const courseSel = ref(initial?.courseId ?? prefill.courseId ?? '');
const choices = (): TaskFormChoices => ({
  type: selectedType.value,
  subject: subjectSel.value,
  course: courseSel.value,
});
/** Before the form fills in the member's own course. */
const openedChoices = choices();

const titleError = ref('');
const subjectError = ref('');
const courseError = ref('');
const subjectOtherError = ref('');
const descriptionError = ref('');
const dueDateError = ref('');
const latestDateError = ref('');

const showDoubleTaskConfirm = ref(false);
const doubleTaskOriginalItem = ref<Task | null>(null);
const doubleCheckPassed = ref(false);
/** The existing task is another written exam on the day, not a duplicate. */
const examConflictShown = ref(false);
const examConflictPassed = ref(false);

const getSubjectName = (item: Pick<Task, 'subjectName' | 'courseName'>) =>
  formatSubjectDisplay(item.subjectName, item.courseName, t, te);

const doubleTaskDueDate = computed(() => {
  if (!doubleTaskOriginalItem.value) return '';
  return formatDueDate(
    new Date(doubleTaskOriginalItem.value.dueDate),
    locale.value,
    'long',
    timeZoneOf(groupId.value),
  );
});

const doubleTaskSubjectName = computed(() => {
  if (!doubleTaskOriginalItem.value) return '';
  return getSubjectName(doubleTaskOriginalItem.value);
});

const doubleTaskConfirmMessage = computed(() => {
  const existing = doubleTaskOriginalItem.value;
  if (!existing) return '';
  if (examConflictShown.value) {
    return t('tasks.confirm_exam_conflict.description', {
      date: doubleTaskDueDate.value,
      subject: doubleTaskSubjectName.value,
    });
  }
  if (existing.category === 'exam') {
    return t('tasks.confirm_duplicate.description_exam', {
      date: doubleTaskDueDate.value,
      subject: doubleTaskSubjectName.value,
    });
  }
  if (existing.type) {
    return t('tasks.confirm_duplicate.description_with_type', {
      date: doubleTaskDueDate.value,
      type: t(`tasks.types.${existing.type}`),
      subject: doubleTaskSubjectName.value,
    });
  }
  return t('tasks.confirm_duplicate.description', {
    date: doubleTaskDueDate.value,
    subject: doubleTaskSubjectName.value,
  });
});

const enrolledCourseId = (subjectId: string) =>
  enrolledCourseForSubjectId(subjectId)?.id ?? '';

watch(
  subjectSel,
  (subjectId) => {
    courseSel.value = enrolledCourseId(subjectId);
  },
  { flush: 'sync' },
);

// A prefilled subject starts out with the member's course, like a picked one.
if (prefill.subjectId && !courseSel.value) {
  courseSel.value = enrolledCourseId(prefill.subjectId);
}

// Subjects can still be loading while the form is open, so the preselection
// is retried once they arrive - without overwriting an existing choice.
watch(
  () => subjectSource.subjects.value,
  () => {
    if (!courseSel.value) {
      courseSel.value = enrolledCourseId(subjectSel.value);
    }
  },
);

const submitting = ref(false);
const submitError = ref('');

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

const selectableSubjects = computed(() =>
  selectedType.value === 'dalton'
    ? subjectSource.daltonSubjects.value
    : subjectSource.subjects.value,
);

// A subject picked for another type may not be offered for Dalton tasks.
watch(selectedType, () => {
  const current = subjectSel.value;
  if (
    selectedType.value === 'dalton' &&
    subjectSource.subjects.value.length > 0 &&
    current &&
    current !== OTHER_SUBJECT &&
    !selectableSubjects.value.some((s) => s.id === current)
  ) {
    subjectSel.value = '';
  }
});

const subjectOptions = computed(() => [
  ...userSubjectsFirst(selectableSubjects.value).map((s) => ({
    label: subjectLabel(s.name, t, te),
    value: s.id,
  })),
  { label: t('common.select.other'), value: OTHER_SUBJECT },
]);

const selectedSubject = computed(() =>
  subjectSource.subjects.value.find((s) => s.id === subjectSel.value),
);

const selectedSubjectHasCourses = computed(() => {
  const subject = selectedSubject.value;
  if (!subject?.courses) return false;
  return subjectNeedsCourseChoice(subject.category, subject.courses.length);
});

const courseOptions = computed(() =>
  (selectedSubject.value?.courses ?? []).map((c) => ({
    label: courseLabel(c.name, t, te),
    value: c.id,
    hint: courseTypeHint(c.courseType, t, te),
  })),
);

const now = new Date();
const minDate = new Date();
minDate.setDate(now.getDate() - 2);
minDate.setHours(0, 0, 0, 0);

const maxDate = new Date();
maxDate.setDate(now.getDate() + 365);
maxDate.setHours(23, 59, 59, 999);

function isoDateOnlyFromIso(iso: string) {
  try {
    const d = new Date(iso);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

const initialDueKey = initial ? isoDateOnlyFromIso(initial.dueDate) : null;
const minDateLimitKey = isoDateOnlyFromIso(minDate.toISOString());
const maxDateLimitKey = isoDateOnlyFromIso(maxDate.toISOString());
const minDateKey = computed(() =>
  userStore.isSuperadmin ? undefined : minDateLimitKey,
);
const maxDateKey = computed(() =>
  userStore.isSuperadmin ? undefined : maxDateLimitKey,
);

/** The subject's lessons tell when the task is likely due; a typed name has none. */
const timingSubject = computed(() =>
  selectedSubject.value
    ? {
        subjectId: selectedSubject.value.id,
        courseId: selectedSubjectHasCourses.value
          ? courseSel.value || null
          : null,
      }
    : null,
);

const timing = useTaskFormTiming({
  groupId,
  category: activeCategory,
  type: selectedType,
  subject: timingSubject,
  initialDate:
    initialDueKey ?? prefill.dueDate ?? isoDateOnlyFromIso(now.toISOString()),
  dateGiven: !!initial || !!prefill.dueDate,
  initial: initial ?? prefill,
  now,
});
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
    const type = suggestion.type;
    const compatible =
      type !== 'dalton' ||
      !subjectSel.value ||
      subjectSel.value === OTHER_SUBJECT ||
      subjectSource.daltonSubjects.value.some((s) => s.id === subjectSel.value);
    if (
      type &&
      compatible &&
      untouched('selectedType') &&
      !selectedType.value &&
      availableTypes.value.includes(type)
    ) {
      selectedType.value = type;
    }
    timing.applyDraft(suggestion, untouched);
  },
);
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
    doubleCheckPassed.value = false;
  },
);

// A field's error goes as soon as the field is edited; submitting checks
// again. The course error names the subject, so a new subject ends it too.
const fieldsOfErrors = [
  [title, titleError],
  [subjectSel, subjectError],
  [[subjectSel, courseSel], courseError],
  [subjectOther, subjectOtherError],
  [description, descriptionError],
  [dueDate, dueDateError],
  [[dueDate, latestDate], latestDateError],
] as const;
for (const [field, error] of fieldsOfErrors) {
  watch(field, () => {
    error.value = '';
  });
}

/**
 * A typed name the group offers after all, in any language or spelling,
 * becomes that subject instead of a detached label.
 */
function groupSubjectForTypedName(typed: string): Subject | undefined {
  const lower = typed.toLowerCase();
  const builtInKey = builtInSubjectKey(typed);
  return subjectSource.subjects.value.find(
    (s) =>
      s.name.toLowerCase() === lower ||
      s.name === builtInKey ||
      subjectLabel(s.name, t, te).toLowerCase() === lower,
  );
}

async function submit() {
  if (filesUploading.value) return;
  submitting.value = true;
  submitError.value = '';

  titleError.value = '';
  subjectError.value = '';
  courseError.value = '';
  subjectOtherError.value = '';
  descriptionError.value = '';
  dueDateError.value = '';
  latestDateError.value = '';

  let hasValidationErrors = false;
  let subject: ItemSubjectDto | null = null;

  if (!subjectSel.value) {
    subjectError.value = t('tasks.errors.custom_subject_missing');
    hasValidationErrors = true;
  } else if (subjectSel.value === OTHER_SUBJECT) {
    const typed = subjectOther.value.trim();
    const offered = typed ? groupSubjectForTypedName(typed) : undefined;
    if (!typed) {
      subjectOtherError.value = t('tasks.errors.custom_subject_missing');
      hasValidationErrors = true;
    } else if (typed.length > CUSTOM_SUBJECT_MAX_LENGTH) {
      subjectOtherError.value = t('tasks.errors.custom_subject_too_long', {
        max: CUSTOM_SUBJECT_MAX_LENGTH,
      });
      hasValidationErrors = true;
    } else if (offered) {
      subject = { subjectId: offered.id, courseId: null };
    } else {
      subject = { customName: typed };
    }
  } else if (selectedSubjectHasCourses.value && !courseSel.value) {
    courseError.value = t('tasks.errors.course_missing', {
      course: subjectLabel(selectedSubject.value?.name ?? '', t, te),
    });
    hasValidationErrors = true;
  } else {
    subject = {
      subjectId: subjectSel.value,
      courseId: selectedSubjectHasCourses.value ? courseSel.value : null,
    };
  }

  const cleanTitle = title.value.trim();
  if (!cleanTitle) {
    titleError.value = t('tasks.errors.title_missing');
    hasValidationErrors = true;
  } else if (cleanTitle.length > TITLE_MAX_LENGTH) {
    titleError.value = t('tasks.errors.title_too_long', {
      max: TITLE_MAX_LENGTH,
    });
    hasValidationErrors = true;
  }

  const cleanDesc = description.value.trim();
  if (cleanDesc.length > DESCRIPTION_MAX_LENGTH) {
    descriptionError.value = t('tasks.errors.description_too_long', {
      max: DESCRIPTION_MAX_LENGTH,
    });
    hasValidationErrors = true;
  }

  if (fileQuotaError.value) hasValidationErrors = true;

  // Read as a local day, which `new Date` would take for midnight in UTC.
  const selectedDate = parseIsoDate(dueDate.value);
  selectedDate.setHours(23, 59, 0, 0);

  // Old tasks stay editable: the allowed range only applies to a new date.
  // Superadmins can backdate or schedule tasks freely.
  if (!dueDateUnchanged.value && !userStore.isSuperadmin) {
    if (selectedDate < minDate) {
      dueDateError.value =
        activeCategory.value === 'exam'
          ? t('tasks.errors.date_too_early')
          : t('tasks.errors.due_date_too_early');
      hasValidationErrors = true;
    } else if (selectedDate > maxDate) {
      dueDateError.value =
        activeCategory.value === 'exam'
          ? t('tasks.errors.date_too_late')
          : t('tasks.errors.due_date_too_late');
      hasValidationErrors = true;
    }
  }

  const { due } = timing.timing.value;
  if (due.kind === 'individual') {
    if (due.latest < due.earliest) {
      latestDateError.value = t('tasks.errors.latest_date_too_early');
      hasValidationErrors = true;
    } else if (!userStore.isSuperadmin && due.latest > maxDateLimitKey) {
      latestDateError.value = t('tasks.errors.date_too_late');
      hasValidationErrors = true;
    }
  }

  if (hasValidationErrors || !subject) {
    haptic('error');
    submitting.value = false;
    return;
  }

  const payload = {
    title: cleanTitle,
    subject,
    description: cleanDesc,
    ...timingPayload(timing.timing.value),
  };
  const dueAt = selectedDate.toISOString();

  try {
    if (initial) {
      await saveTask.mutateAsync({
        id: initial.id,
        body: {
          ...payload,
          type: selectedType.value,
          ...(dueDateUnchanged.value ? {} : { dueDate: dueAt }),
        },
      });
    } else {
      await createTask.mutateAsync({
        ...payload,
        dueDate: dueAt,
        category: activeCategory.value,
        type: selectedType.value,
        // An existing task's files are changed through their own endpoints.
        attachmentIds: formFiles.value.map((file) => file.id),
        confirmDuplicate: doubleCheckPassed.value,
        confirmExamConflict: examConflictPassed.value,
      });
    }

    emit('success');
  } catch (e: unknown) {
    const existing = existingTaskToConfirm(e);
    if (existing) {
      doubleTaskOriginalItem.value = existing;
      showDoubleTaskConfirm.value = true;
      return;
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

/** The task a refused create asks the user to look at before going on. */
function existingTaskToConfirm(e: unknown): Task | undefined {
  if (!(e instanceof ApiError)) return undefined;
  if (e.code === 'DUPLICATE_ITEM' && e.body?.duplicate) {
    examConflictShown.value = false;
    return e.body.duplicate;
  }
  if (e.code === 'EXAM_CONFLICT' && e.body?.conflict) {
    examConflictShown.value = true;
    return e.body.conflict;
  }
  return undefined;
}

async function confirmDoubleTaskSubmit() {
  if (examConflictShown.value) examConflictPassed.value = true;
  else doubleCheckPassed.value = true;
  showDoubleTaskConfirm.value = false;
  await submit();
}

function viewExisting() {
  if (!doubleTaskOriginalItem.value) return;
  showDoubleTaskConfirm.value = false;
  emit('cancel');
  void router.push(taskRoute(groupId.value, doubleTaskOriginalItem.value.id));
}

/** What would be lost on closing: text, choices, and a new task's files. */
const hasUnsavedInput = computed(
  () =>
    title.value !== (initial?.title || '') ||
    description.value !== (initial?.description || '') ||
    subjectOther.value !== initialSubjectOther ||
    hasUnsavedChoice(choices(), openedChoices, {
      isNew: !initial,
      ownCourse: enrolledCourseId(subjectSel.value),
    }) ||
    timing.isChanged.value ||
    (!initial && (formFiles.value.length > 0 || filesUploading.value)),
);

const confirmModal = useConfirmModal();
// A second cancel while the question is up must not ask again.
let askingToDiscard = false;

async function requestCancel() {
  if (askingToDiscard) return;
  if (hasUnsavedInput.value) {
    askingToDiscard = true;
    const discard = await confirmModal.ask({
      title: t('common.confirm_discard.title'),
      content: t('common.confirm_discard.description'),
      submitText: t('common.actions.discard'),
      danger: true,
    });
    askingToDiscard = false;
    if (!discard) return;
  }
  emit('cancel');
}

const titleInputRef = ref<{ focus: () => void } | null>(null);

// Subjects belong to one group, so choosing another one swaps the whole list.
watch(groupId, () => {
  if (subjectSel.value !== OTHER_SUBJECT) subjectSel.value = '';
  courseSel.value = '';
});

onMounted(() => {
  if (prefill.sharedFiles) void addFiles(prefill.sharedFiles);
  else if (prefill.focusTitle) focusWithKeyboard(titleInputRef.value);
  else if (initial) titleInputRef.value?.focus();
});

const dateLabel = computed(() => {
  if (hasIndividualDates.value) return t('tasks.fields.earliest_date');
  return isExam.value ? t('tasks.fields.date') : t('tasks.fields.due_date');
});

/** The select's value for an exam without a length. */
const NO_LENGTH = '';

const lengthOptions = computed(() => [
  { label: t('tasks.timing.options.no_length'), value: NO_LENGTH },
  ...EXAM_LENGTHS_MINS.map((minutes) => ({
    label: t('schedule.minutes', { minutes }),
    value: String(minutes),
  })),
]);

const lengthValue = computed({
  get: () => (lengthMins.value === null ? NO_LENGTH : String(lengthMins.value)),
  set: (value: string) => {
    lengthMins.value = value === NO_LENGTH ? null : Number(value);
  },
});
</script>

<template>
  <BaseModal
    :open="open"
    :submit="submit"
    :requirement="!filesUploading"
    :error="submitError"
    :loading="submitting"
    header-actions
    class="outline-2 transition-[outline-color] duration-(--duration-focus) ease-(--ease-focus)"
    :class="isDragging ? 'outline-accent' : 'outline-transparent'"
    v-on="dropHandlers"
    @cancel="requestCancel"
  >
    <template #title>
      <span class="flex items-center gap-2 min-w-0">
        <span class="shrink-0">
          {{ initial ? t('tasks.form.edit') : t('tasks.form.new') }}
        </span>
        <GroupSelect
          v-if="canChooseGroup && !local && !initial"
          v-model="groupId"
          permission="create_items"
        />
      </span>
    </template>

    <template #content>
      <!-- Positioned against the dialog, so it lines the whole card. The
           dialog's opaque scroller would hide an inset shadow of its own. -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 z-40 rounded-2xl inset-shadow-drop-target transition-opacity duration-(--duration-focus) ease-(--ease-focus)"
        :class="isDragging ? 'opacity-100' : 'opacity-0'"
      />

      <BaseFormGroup v-if="!initial" id="category">
        <BaseTabs
          :items="categoryTabItems"
          :active-id="activeCategory"
          :label="t('tasks.fields.category')"
          @change="activeCategory = $event as TaskCategory"
        />
      </BaseFormGroup>

      <TaskFormFiles
        :editing="!!initial"
        :form-files="formFiles"
        :files-uploading="filesUploading"
        :file-upload-error="fileQuotaError || fileUploadError"
        :can-attach-files="canAttachFiles"
        :can-remove-file="canRemoveFile"
        :removing-id="removingId"
        @pick="pickFiles"
        @scan="scanFiles"
        @remove="removeFile"
      />

      <BaseFormGroup id="type">
        <BaseLabel for="type">{{ t('tasks.fields.type') }}</BaseLabel>
        <div
          id="type"
          class="flex flex-wrap gap-2"
          role="group"
          :aria-label="t('tasks.fields.type')"
        >
          <BaseButton
            v-for="type in availableTypes"
            :key="type"
            type="button"
            size="sm"
            :variant="selectedType === type ? 'action' : 'ghost'"
            :surface="selectedType !== type"
            :aria-pressed="selectedType === type"
            @click="toggleType(type)"
          >
            {{ t(`tasks.types.${type}`) }}
          </BaseButton>
        </div>
      </BaseFormGroup>

      <BaseFormGroup id="title" :error="titleError">
        <BaseLabel for="title" required>{{
          t('tasks.fields.title')
        }}</BaseLabel>
        <BaseInput
          id="title"
          ref="titleInputRef"
          v-model="title"
          :aria-describedby="titleError ? 'title-error' : undefined"
        />
      </BaseFormGroup>

      <BaseFormGroup id="subject" :error="subjectError">
        <BaseLabel for="subject" required>{{
          t('tasks.fields.subject')
        }}</BaseLabel>
        <BaseSelect
          id="subject"
          v-model="subjectSel"
          :options="subjectOptions"
          :aria-describedby="subjectError ? 'subject-error' : undefined"
        />
      </BaseFormGroup>

      <BaseFormGroup
        v-if="selectedSubjectHasCourses"
        id="courseSel"
        :error="courseError"
      >
        <BaseLabel for="courseSel" required>{{
          t('tasks.fields.course')
        }}</BaseLabel>
        <BaseSelect
          id="courseSel"
          v-model="courseSel"
          :options="courseOptions"
          :aria-describedby="courseError ? 'courseSel-error' : undefined"
        />
      </BaseFormGroup>

      <BaseFormGroup
        v-if="subjectSel === OTHER_SUBJECT"
        id="subjectOther"
        :error="subjectOtherError"
      >
        <BaseLabel for="subjectOther" required>{{
          t('tasks.fields.custom_subject')
        }}</BaseLabel>
        <BaseInput
          id="subjectOther"
          v-model="subjectOther"
          :maxlength="CUSTOM_SUBJECT_MAX_LENGTH"
          :aria-describedby="
            subjectOtherError ? 'subjectOther-error' : undefined
          "
        />
      </BaseFormGroup>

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

      <div class="flex flex-col gap-4 sm:flex-row sm:gap-3">
        <BaseFormGroup id="dueDate" :error="dueDateError" class="min-w-0">
          <BaseLabel for="dueDate" required>{{ dateLabel }}</BaseLabel>
          <BaseDatePicker
            id="dueDate"
            v-model="date"
            :min="minDateKey"
            :max="maxDateKey"
            shortcuts
            :aria-describedby="dueDateError ? 'dueDate-error' : undefined"
          />
        </BaseFormGroup>

        <BaseFormGroup
          v-if="hasIndividualDates"
          id="latestDate"
          :error="latestDateError"
          class="min-w-0"
        >
          <BaseLabel for="latestDate" required>{{
            t('tasks.fields.latest_date')
          }}</BaseLabel>
          <BaseDatePicker
            id="latestDate"
            v-model="latestDate"
            :min="date ?? minDateKey"
            :max="maxDateKey"
            shortcuts
            :aria-describedby="latestDateError ? 'latestDate-error' : undefined"
          />
        </BaseFormGroup>

        <BaseFormGroup v-else id="dueTime" class="min-w-0">
          <BaseLabel for="dueTime">{{ t('tasks.fields.time') }}</BaseLabel>
          <TaskDueTimeSelect
            id="dueTime"
            v-model="timeChoice"
            :lesson-slot="lessonSlot"
            :periods="periods"
            :exam="isExam"
          />
        </BaseFormGroup>
      </div>

      <BaseFormGroup v-if="isExam" id="examLength">
        <BaseLabel for="examLength">{{ t('tasks.fields.length') }}</BaseLabel>
        <BaseSelect
          id="examLength"
          v-model="lengthValue"
          :options="lengthOptions"
        />
      </BaseFormGroup>

      <BaseFormGroup id="description" :error="descriptionError">
        <BaseLabel for="description">{{
          t('tasks.fields.description')
        }}</BaseLabel>
        <BaseMarkdownTextarea
          id="description"
          v-model="description"
          rows="4"
          max-rows="8"
          :aria-describedby="descriptionError ? 'description-error' : undefined"
        ></BaseMarkdownTextarea>
      </BaseFormGroup>
    </template>

    <template #action-text>
      {{ initial ? t('common.actions.save') : t('common.actions.create') }}
    </template>
  </BaseModal>

  <BaseModal
    :open="showDoubleTaskConfirm"
    sheet
    :submit="viewExisting"
    :cancel="confirmDoubleTaskSubmit"
    :loading="submitting"
    @cancel="showDoubleTaskConfirm = false"
  >
    <template #title>
      {{
        examConflictShown
          ? t('tasks.confirm_exam_conflict.title')
          : t('tasks.confirm_duplicate.title')
      }}
    </template>

    <template #content>
      <p class="mt-0 mb-4">
        {{ doubleTaskConfirmMessage }}
      </p>

      <TaskPreview
        v-if="doubleTaskOriginalItem"
        :title="doubleTaskOriginalItem.title"
        :description="doubleTaskOriginalItem.description"
        :note="doubleTaskOriginalItem.editorNote"
        :attachments="doubleTaskOriginalItem.attachments"
      >
        <template #meta>
          <TaskMeta
            :item="doubleTaskOriginalItem"
            :time-zone="timeZoneOf(groupId)"
            show-category
            exact-date
          />
        </template>
      </TaskPreview>
    </template>

    <template #action-text>
      {{ t('tasks.actions.view_existing') }}
    </template>

    <template #cancel-text>
      {{ t('tasks.actions.create_anyway') }}
    </template>
  </BaseModal>
</template>
