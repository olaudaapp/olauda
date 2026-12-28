<script setup lang="ts">
import { useFileDraft } from '@/modules/groups/composables/useFileDraft';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import type {
  CreateNoteDto,
  ItemSubjectDto,
  UpdateNoteDto,
} from '@/api/schema';
import { haptic } from '@/common/utils/haptics';
import { focusWithKeyboard } from '@/common/utils/nativeKeyboard';
import { useEnrolledCourses } from '@/modules/courses/composables/useEnrolledCourses';
import { useGroupSubjects } from '@/modules/courses/composables/useGroupSubjects';
import {
  CUSTOM_SUBJECT_MAX_LENGTH,
  subjectNeedsCourseChoice,
} from '@/modules/courses/types';
import {
  builtInSubjectKey,
  courseLabel,
  courseTypeHint,
  subjectLabel,
} from '@/modules/courses/utils/subjectLabels';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useFileDrop } from '@/modules/tasks/composables/useFileDrop';
import {
  chooseFiles,
  scanDocuments,
} from '@/modules/tasks/utils/acceptedFiles';
import type { TaskFile } from '@/modules/tasks/types';
import {
  NOTE_CONTENT_MAX_LENGTH,
  NOTE_TITLE_MAX_LENGTH,
  NOTE_TOPIC_MAX_LENGTH,
  type Note,
  type NoteLesson,
  type NotePrefill,
} from '@/modules/notes/types';
import { noteKeys } from '@/modules/notes/utils/noteQueries';
import { hasTopic, topicsOf } from '@/modules/notes/utils/shelves';
import { useNoteFileUpload } from '@/modules/notes/composables/useNoteFileUpload';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import {
  isSameLesson,
  type LessonOccurrence,
} from '@/modules/notes/utils/noteLessons';
import {
  lessonOptionValue,
  useNoteLessonOptions,
} from '@/modules/notes/composables/useNoteLessonOptions';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import GroupSelect from '@/modules/groups/components/GroupSelect.vue';
import TaskFormFiles from '@/modules/tasks/components/TaskFormFiles.vue';

const OTHER_SUBJECT = '__OTHER__';
/** The lesson select's value for a note from no lesson in particular. */
const NO_LESSON = '';

/** How many of a shelf's topics the form offers to pick with one press. */
const SUGGESTED_TOPICS = 6;

const props = defineProps<{
  groupId: string;
  /** Only for editing. */
  initial?: Note | null;
  /** Only for a new note. */
  prefill?: NotePrefill;
  local?: boolean;
  open: boolean;
}>();
const emit = defineEmits<{ (e: 'cancel'): void; (e: 'success'): void }>();

// Read once: every opening mounts a new form.
const { initial, prefill = {} } = props;

const i18n = useI18n();
const { t } = i18n;
const te = i18n.te.bind(i18n);

const { userGroups } = useGroups();
const groupId = ref(props.groupId);
/** Only worth showing when the user could mean more than one group. */
const canChooseGroup = computed(
  () =>
    userGroups.value.length > 1 &&
    !filesUploading.value &&
    !formFiles.value.length,
);

const subjectSource = useGroupSubjects(groupId);
const { enrolledCourseForSubjectId, userSubjectsFirst } = useEnrolledCourses(
  subjectSource.subjects,
);
const { canAttachFiles, canDeleteFile } = useNotePermissions(groupId);
const library = useNoteLibrary(groupId);

const title = ref(initial?.title ?? prefill.title ?? '');
/** A subject id, or {@link OTHER_SUBJECT} for a name typed in by hand. */
const subjectSel = ref(
  initial ? (initial.subjectId ?? OTHER_SUBJECT) : (prefill.subjectId ?? ''),
);
const initialSubjectOther =
  initial && !initial.subjectId ? initial.subjectName : '';
const subjectOther = ref(initialSubjectOther);
const courseSel = ref(initial?.courseId ?? prefill.courseId ?? '');
const topic = ref(initial?.topic ?? prefill.topic ?? '');
const content = ref(initial?.content ?? prefill.content ?? '');

const initialLesson: NoteLesson | null =
  initial?.lessonId && initial.lessonDate
    ? { lessonId: initial.lessonId, date: initial.lessonDate }
    : (prefill.lesson ?? null);
const lessonSel = ref(
  initialLesson ? lessonOptionValue(initialLesson) : NO_LESSON,
);
/**
 * The member chose the lesson, or the form opened with one; from then on a
 * new subject no longer brings its current lesson along.
 */
const lessonChosen = ref(!!initialLesson || !!initial);

const selectedSubject = computed(() =>
  subjectSource.subjects.value.find(({ id }) => id === subjectSel.value),
);
const selectedSubjectHasCourses = computed(() => {
  const subject = selectedSubject.value;
  return (
    !!subject &&
    subjectNeedsCourseChoice(subject.category, subject.courses.length)
  );
});

const lessonSubject = computed(() =>
  selectedSubject.value
    ? {
        subjectId: selectedSubject.value.id,
        courseId: courseSel.value || null,
      }
    : null,
);
const lessonOptions = useNoteLessonOptions(groupId, lessonSubject);

/**
 * A note started without a subject is most likely about the lesson that is
 * on, or just was: it fills in its subject and course. Settled once the
 * subject is chosen, by that lesson or by the member.
 */
function takeSubjectOfCurrentLesson(current: LessonOccurrence | null) {
  if (subjectSel.value) return true;
  if (!current) return false;
  subjectSel.value = current.lesson.subjectId ?? '';
  courseSel.value = current.lesson.courseId ?? '';
  return true;
}

// The schedule may still be loading, so the lesson can come later.
if (
  !initial &&
  !prefill.subjectId &&
  !takeSubjectOfCurrentLesson(lessonOptions.current.value)
) {
  const stopFollowing = watch(
    () => lessonOptions.current.value,
    (current) => {
      if (takeSubjectOfCurrentLesson(current)) stopFollowing();
    },
  );
}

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
if (subjectSel.value && !courseSel.value) {
  courseSel.value = enrolledCourseId(subjectSel.value);
}

// Subjects can still be loading while the form is open, so the preselection
// is retried once they arrive, without overwriting an existing choice.
watch(
  () => subjectSource.subjects.value,
  () => {
    if (!courseSel.value && subjectSel.value !== OTHER_SUBJECT) {
      courseSel.value = enrolledCourseId(subjectSel.value);
    }
  },
);

// Until the member picks a lesson, the subject's current lesson follows it,
// or for notes from files its latest one.
const fromFiles = ref(false);
const followedLesson = computed(() =>
  fromFiles.value ? lessonOptions.latest.value : lessonOptions.current.value,
);
watch(
  followedLesson,
  (followed) => {
    if (lessonChosen.value) return;
    lessonSel.value = followed ? lessonOptionValue(followed) : NO_LESSON;
  },
  { immediate: true },
);

function chooseLesson(value: string) {
  lessonSel.value = value;
  lessonChosen.value = true;
}

/** The chosen lesson, also one the recent lessons no longer list. */
const chosenLesson = computed<NoteLesson | null>(() => {
  if (lessonSel.value === NO_LESSON) return null;
  const listed = lessonOptions.occurrences.value.find(
    (occurrence) => lessonOptionValue(occurrence) === lessonSel.value,
  );
  if (listed) return { lessonId: listed.lessonId, date: listed.date };
  return initialLesson && lessonOptionValue(initialLesson) === lessonSel.value
    ? initialLesson
    : null;
});

const lessonSelectOptions = computed(() => {
  const options = [
    { label: t('notes.lesson.none'), value: NO_LESSON },
    ...lessonOptions.options.value,
  ];
  // A note keeps its lesson even once it is older than the lessons listed.
  if (
    initialLesson &&
    !options.some(({ value }) => value === lessonOptionValue(initialLesson))
  ) {
    options.push({
      label: lessonOptions.formatLessonDay(initialLesson),
      value: lessonOptionValue(initialLesson),
    });
  }
  return options;
});

const subjectOptions = computed(() => [
  ...userSubjectsFirst(subjectSource.subjects.value).map((subject) => ({
    label: subjectLabel(subject.name, t, te),
    value: subject.id,
  })),
  { label: t('common.select.other'), value: OTHER_SUBJECT },
]);

const courseOptions = computed(() =>
  (selectedSubject.value?.courses ?? []).map((course) => ({
    label: courseLabel(course.name, t, te),
    value: course.id,
    hint: courseTypeHint(course.courseType, t, te),
  })),
);

/** The topics already used in the course the note goes to. */
const topicSuggestions = computed(() => {
  const subject = selectedSubject.value;
  const courseNotes =
    subjectSel.value === OTHER_SUBJECT
      ? library.shelfFor({
          subjectId: null,
          subjectName: subjectOther.value,
          courseId: null,
        })
      : subject &&
        library.shelfFor({
          subjectId: subject.id,
          subjectName: subject.name,
          courseId: courseSel.value || null,
        });
  return topicsOf(courseNotes?.notes ?? []).slice(0, SUGGESTED_TOPICS);
});

const isTopicChosen = (suggestion: string) =>
  hasTopic({ topic: topic.value }, suggestion);

function chooseTopic(suggestion: string) {
  topic.value = isTopicChosen(suggestion) ? '' : suggestion;
}

// Files of a new note stay in the form until it is created.
const formFiles = ref<TaskFile[]>([...(initial?.attachments ?? [])]);
const {
  uploading: filesUploading,
  uploadError: fileUploadError,
  uploadFiles,
  removingId,
  removeAttachment,
} = useNoteFileUpload(groupId);

const canRemoveFile = (file: TaskFile) =>
  !initial || ('createdBy' in file && canDeleteFile(initial, file));

const draft = useFileDraft(
  !!initial,
  groupId,
  () => 'note',
  {
    title,
    subject: subjectSel,
    course: courseSel,
    topic,
  },
  (suggestion, untouched) => {
    if (!lessonSel.value && !lessonChosen.value) fromFiles.value = true;
    if (suggestion.topic && !topic.value && untouched('topic'))
      topic.value = suggestion.topic;
  },
);

async function addFiles(files: File[]) {
  if (filesUploading.value || !files.length || !canAttachFiles.value) return;
  const added = await uploadFiles(files, {
    draft: draft.begin(),
    held: formFiles.value,
    noteId: initial?.id,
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

async function removeFile(file: TaskFile) {
  const removed = initial ? await removeAttachment(initial.id, file.id) : true;
  if (removed) {
    formFiles.value = formFiles.value.filter(({ id }) => id !== file.id);
  }
}

const { isDragOver: isDragging, handlers: dropHandlers } = useFileDrop(
  (files) => void addFiles(files),
  { enabled: canAttachFiles },
);

const titleError = ref('');
const subjectError = ref('');
const courseError = ref('');
const subjectOtherError = ref('');
const topicError = ref('');
const contentError = ref('');

// A field's error goes as soon as the field is edited; submitting checks
// again. The course error names the subject, so a new subject ends it too.
const fieldsOfErrors = [
  [title, titleError],
  [subjectSel, subjectError],
  [[subjectSel, courseSel], courseError],
  [subjectOther, subjectOtherError],
  [topic, topicError],
  [content, contentError],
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
function groupSubjectForTypedName(typed: string) {
  const lower = typed.toLowerCase();
  const builtInKey = builtInSubjectKey(typed);
  return subjectSource.subjects.value.find(
    (s) =>
      s.name.toLowerCase() === lower ||
      s.name === builtInKey ||
      subjectLabel(s.name, t, te).toLowerCase() === lower,
  );
}

/** The subject as the server takes it, or null with its field's error set. */
function validSubject(): ItemSubjectDto | null {
  if (!subjectSel.value) {
    subjectError.value = t('notes.errors.subject_missing');
    return null;
  }
  if (subjectSel.value === OTHER_SUBJECT) {
    const typed = subjectOther.value.trim();
    if (!typed) {
      subjectOtherError.value = t('tasks.errors.custom_subject_missing');
      return null;
    }
    if (typed.length > CUSTOM_SUBJECT_MAX_LENGTH) {
      subjectOtherError.value = t('tasks.errors.custom_subject_too_long', {
        max: CUSTOM_SUBJECT_MAX_LENGTH,
      });
      return null;
    }
    const offered = groupSubjectForTypedName(typed);
    return offered
      ? { subjectId: offered.id, courseId: null }
      : { customName: typed };
  }
  if (selectedSubjectHasCourses.value && !courseSel.value) {
    courseError.value = t('tasks.errors.course_missing');
    return null;
  }
  return {
    subjectId: subjectSel.value,
    courseId: selectedSubjectHasCourses.value ? courseSel.value : null,
  };
}

function validate() {
  const subject = validSubject();
  const cleanTitle = title.value.trim();
  if (!cleanTitle) {
    titleError.value = t('notes.errors.title_missing');
  } else if (cleanTitle.length > NOTE_TITLE_MAX_LENGTH) {
    titleError.value = t('notes.errors.title_too_long', {
      max: NOTE_TITLE_MAX_LENGTH,
    });
  }
  const cleanTopic = topic.value.trim();
  if (cleanTopic.length > NOTE_TOPIC_MAX_LENGTH) {
    topicError.value = t('notes.errors.topic_too_long', {
      max: NOTE_TOPIC_MAX_LENGTH,
    });
  }
  const cleanContent = content.value.trim();
  if (cleanContent.length > NOTE_CONTENT_MAX_LENGTH) {
    contentError.value = t('notes.errors.content_too_long', {
      max: NOTE_CONTENT_MAX_LENGTH,
    });
  }

  const valid =
    subject && !titleError.value && !topicError.value && !contentError.value;
  return valid
    ? {
        title: cleanTitle,
        subject,
        topic: cleanTopic,
        content: cleanContent,
      }
    : null;
}

const queryClient = useQueryClient();
// The note shows in the library, on its lesson and on its shelf.
const reloadNotes = () =>
  void queryClient.invalidateQueries({
    queryKey: noteKeys.all(groupId.value),
  });

const createNote = useMutation({
  mutationFn: (body: CreateNoteDto) =>
    unwrap(
      api.POST('/groups/{group_id}/notes', {
        params: { path: { group_id: groupId.value } },
        body,
      }),
    ),
  onSuccess: reloadNotes,
});

const saveNote = useMutation({
  mutationFn: ({ id, body }: { id: string; body: UpdateNoteDto }) =>
    unwrap(
      api.PATCH('/groups/{group_id}/notes/{id}', {
        params: { path: { group_id: groupId.value, id } },
        body,
      }),
    ),
  onSuccess: reloadNotes,
});

const submitting = ref(false);
const submitError = ref('');

async function submit() {
  if (filesUploading.value) return;
  submitError.value = '';
  const fields = validate();
  if (!fields) {
    haptic('error');
    return;
  }

  submitting.value = true;
  try {
    if (initial) {
      // An unchanged lesson is left out, so a note from a lesson too long
      // ago to link anew still saves.
      const lessonChanged =
        (chosenLesson.value || initialLesson) &&
        !isSameLesson(chosenLesson.value, initialLesson);
      await saveNote.mutateAsync({
        id: initial.id,
        body: {
          ...fields,
          ...(lessonChanged ? { lesson: chosenLesson.value } : {}),
        },
      });
    } else {
      await createNote.mutateAsync({
        ...fields,
        lesson: chosenLesson.value,
        // An existing note's files are changed through their own endpoints.
        attachmentIds: formFiles.value.map((file) => file.id),
      });
    }
    emit('success');
  } catch (e) {
    // An upload left in the form past its claim window has to be added
    // again.
    submitError.value =
      apiErrorCode(e) === 'UPLOAD_UNAVAILABLE'
        ? t('tasks.errors.upload_unavailable')
        : apiErrorMessage(e, t('notes.errors.save'));
  } finally {
    submitting.value = false;
  }
}

/** What would be lost on closing: typed text, and a new note's files. */
const hasUnsavedInput = computed(
  () =>
    title.value !== (initial?.title ?? '') ||
    content.value !== (initial?.content ?? '') ||
    subjectOther.value !== initialSubjectOther ||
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

// Subjects and lessons belong to one group, so choosing another one swaps
// them all.
watch(groupId, () => {
  if (subjectSel.value !== OTHER_SUBJECT) subjectSel.value = '';
  courseSel.value = '';
  lessonSel.value = NO_LESSON;
  lessonChosen.value = false;
});

const titleInputRef = ref<{ focus: () => void } | null>(null);
onMounted(() => {
  if (prefill.sharedFiles) void addFiles(prefill.sharedFiles);
  else if (prefill.focusTitle) focusWithKeyboard(titleInputRef.value);
  else if (initial) titleInputRef.value?.focus();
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
          {{ initial ? t('notes.form.edit') : t('notes.form.new') }}
        </span>
        <GroupSelect
          v-if="canChooseGroup && !local && !initial"
          v-model="groupId"
          permission="create_notes"
        />
      </span>
    </template>

    <template #content>
      <!-- Positioned against the dialog, so it lines the whole card. -->
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 z-40 rounded-2xl inset-shadow-drop-target transition-opacity duration-(--duration-focus) ease-(--ease-focus)"
        :class="isDragging ? 'opacity-100' : 'opacity-0'"
      />

      <TaskFormFiles
        :editing="!!initial"
        :form-files="formFiles"
        :files-uploading="filesUploading"
        :file-upload-error="fileUploadError"
        :can-attach-files="canAttachFiles"
        :can-remove-file="canRemoveFile"
        :removing-id="removingId"
        @pick="pickFiles"
        @scan="scanFiles"
        @remove="removeFile"
      />

      <BaseFormGroup id="noteTitle" :error="titleError">
        <BaseLabel for="noteTitle" required>{{
          t('notes.fields.title.label')
        }}</BaseLabel>
        <BaseInput
          id="noteTitle"
          ref="titleInputRef"
          v-model="title"
          :maxlength="NOTE_TITLE_MAX_LENGTH"
          :placeholder="t('notes.fields.title.placeholder')"
          :aria-describedby="titleError ? 'noteTitle-error' : undefined"
        />
      </BaseFormGroup>

      <BaseFormGroup id="noteSubject" :error="subjectError">
        <BaseLabel for="noteSubject" required>{{
          t('tasks.fields.subject')
        }}</BaseLabel>
        <BaseSelect
          id="noteSubject"
          v-model="subjectSel"
          :options="subjectOptions"
          :aria-describedby="subjectError ? 'noteSubject-error' : undefined"
        />
      </BaseFormGroup>

      <BaseFormGroup
        v-if="selectedSubjectHasCourses"
        id="noteCourse"
        :error="courseError"
      >
        <BaseLabel for="noteCourse" required>{{
          t('tasks.fields.course')
        }}</BaseLabel>
        <BaseSelect
          id="noteCourse"
          v-model="courseSel"
          :options="courseOptions"
          :aria-describedby="courseError ? 'noteCourse-error' : undefined"
        />
      </BaseFormGroup>

      <BaseFormGroup
        v-if="subjectSel === OTHER_SUBJECT"
        id="noteSubjectOther"
        :error="subjectOtherError"
      >
        <BaseLabel for="noteSubjectOther" required>{{
          t('tasks.fields.custom_subject')
        }}</BaseLabel>
        <BaseInput
          id="noteSubjectOther"
          v-model="subjectOther"
          :maxlength="CUSTOM_SUBJECT_MAX_LENGTH"
          :aria-describedby="
            subjectOtherError ? 'noteSubjectOther-error' : undefined
          "
        />
      </BaseFormGroup>

      <BaseFormGroup
        v-if="subjectSel && subjectSel !== OTHER_SUBJECT"
        id="noteLesson"
      >
        <BaseLabel for="noteLesson">{{ t('notes.fields.lesson') }}</BaseLabel>
        <BaseSelect
          id="noteLesson"
          :model-value="lessonSel"
          :options="lessonSelectOptions"
          @update:model-value="chooseLesson"
        />
      </BaseFormGroup>

      <BaseFormGroup id="noteTopic" :error="topicError">
        <BaseLabel for="noteTopic">{{
          t('notes.fields.topic.label')
        }}</BaseLabel>
        <BaseInput
          id="noteTopic"
          v-model="topic"
          :maxlength="NOTE_TOPIC_MAX_LENGTH"
          :placeholder="t('notes.fields.topic.placeholder')"
          :aria-describedby="topicError ? 'noteTopic-error' : undefined"
        />
        <!-- The shelf's topics, so notes of one unit end up together. -->
        <div
          v-if="topicSuggestions.length"
          class="mt-2 flex flex-wrap gap-2"
          role="group"
          :aria-label="t('notes.topics.label')"
        >
          <BaseButton
            v-for="suggestion in topicSuggestions"
            :key="suggestion"
            type="button"
            size="sm"
            :variant="isTopicChosen(suggestion) ? 'action' : 'ghost'"
            :surface="!isTopicChosen(suggestion)"
            :aria-pressed="isTopicChosen(suggestion)"
            @click="chooseTopic(suggestion)"
          >
            {{ suggestion }}
          </BaseButton>
        </div>
      </BaseFormGroup>

      <BaseFormGroup id="noteContent" :error="contentError">
        <BaseLabel for="noteContent">{{
          t('notes.fields.content.label')
        }}</BaseLabel>
        <BaseMarkdownTextarea
          id="noteContent"
          v-model="content"
          rows="6"
          max-rows="14"
          :placeholder="t('notes.fields.content.placeholder')"
          :aria-describedby="contentError ? 'noteContent-error' : undefined"
        ></BaseMarkdownTextarea>
      </BaseFormGroup>
    </template>

    <template #action-text>
      {{ initial ? t('common.actions.save') : t('common.actions.create') }}
    </template>
  </BaseModal>
</template>
