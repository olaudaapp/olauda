<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import type { CreateNoteDto, UpdateNoteDto } from '@/api/schema';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { haptic } from '@/common/utils/haptics';
import { focusWithKeyboard } from '@/common/utils/nativeKeyboard';
import CourseSubjectFields from '@/modules/courses/components/CourseSubjectFields.vue';
import {
  OTHER_SUBJECT,
  useSubjectChoice,
} from '@/modules/courses/composables/useSubjectChoice';
import GroupSelect from '@/modules/groups/components/GroupSelect.vue';
import { useFileDraft } from '@/modules/groups/composables/useFileDraft';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useNoteFileUpload } from '@/modules/notes/composables/useNoteFileUpload';
import {
  lessonOptionValue,
  useNoteLessonOptions,
} from '@/modules/notes/composables/useNoteLessonOptions';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import {
  NOTE_CONTENT_MAX_LENGTH,
  NOTE_TITLE_MAX_LENGTH,
  type Note,
  type NoteLesson,
  type NotePrefill,
} from '@/modules/notes/types';
import { hasUnsavedNoteChoice } from '@/modules/notes/utils/noteFormChoices';
import {
  isSameLesson,
  type LessonOccurrence,
} from '@/modules/notes/utils/noteLessons';
import { noteKeys } from '@/modules/notes/utils/noteQueries';
import { titledNote } from '@/modules/notes/utils/noteTitle';
import TaskFormFiles from '@/modules/tasks/components/TaskFormFiles.vue';
import { useFormFiles } from '@/modules/tasks/composables/useFormFiles';
import { useFormCancel } from '@/shell/composables/useFormCancel';

/** The lesson select's value for a note about no lesson in particular. */
const NO_LESSON = '';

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

const { t } = useI18n();
const isMobile = useIsMobileViewport();

const { userGroups } = useGroups();
const groupId = ref(props.groupId);

const title = ref(initial?.title ?? prefill.title ?? '');
const content = ref(initial?.content ?? prefill.content ?? '');
/** The title and text as they are saved. Without a title, the text gives one. */
const written = computed(() =>
  titledNote({ title: title.value, content: content.value }),
);

const subject = useSubjectChoice({ groupId, initial, prefill });
const { subjectSel, subjectOther, courseSel, selectedSubject } = subject;
// Only its author edits a note, so one without a course gets the author's own.
subject.fillInOwnCourse();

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

const lessonSubject = computed(() =>
  selectedSubject.value
    ? {
        subjectId: selectedSubject.value.id,
        courseId: courseSel.value || null,
      }
    : null,
);
const lessonOptions = useNoteLessonOptions(groupId, lessonSubject);

// What the form holds without the member's doing, so closing loses none of it.
const filledIn = reactive({
  subject: subject.opened.subject,
  course: subject.opened.course,
  lesson: lessonSel.value,
});

/**
 * A note started without a subject is most likely about the lesson that is
 * on, or just was: it fills in its subject and course. Settled once the
 * subject is chosen, by that lesson or by the member.
 */
function takeSubjectOfCurrentLesson(current: LessonOccurrence | null) {
  if (subjectSel.value) return true;
  if (!current) return false;
  const { subjectId, courseId } = current.lesson;
  subjectSel.value = subjectId ?? '';
  if (courseId) courseSel.value = courseId;
  filledIn.subject = subjectSel.value;
  filledIn.course = courseSel.value;
  return true;
}

// The schedule may still be loading, so the lesson can come later.
if (!initial && !takeSubjectOfCurrentLesson(lessonOptions.current.value)) {
  const stopFollowing = watch(
    () => lessonOptions.current.value,
    (current) => {
      if (takeSubjectOfCurrentLesson(current)) stopFollowing();
    },
  );
}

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
    filledIn.lesson = lessonSel.value;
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
  const options = [...lessonOptions.options.value];
  // A note keeps its lesson, also one before or after the lessons listed.
  if (
    initialLesson &&
    !options.some(({ value }) => value === lessonOptionValue(initialLesson))
  ) {
    const later = lessonOptions.occurrences.value.filter(
      ({ date }) => date > initialLesson.date,
    );
    options.splice(later.length, 0, {
      label: lessonOptions.formatLessonDay(initialLesson),
      value: lessonOptionValue(initialLesson),
    });
  }
  return [{ label: t('notes.lesson.none'), value: NO_LESSON }, ...options];
});

const draft = useFileDraft(
  !!initial,
  groupId,
  () => 'note',
  {
    title,
    subject: subjectSel,
    course: courseSel,
  },
  () => {
    if (!lessonSel.value && !lessonChosen.value) fromFiles.value = true;
  },
);

const files = useFormFiles({
  initial,
  permissions: useNotePermissions(groupId),
  draft,
  upload: useNoteFileUpload(groupId),
});
const {
  formFiles,
  uploading: filesUploading,
  isDragOver: isDragging,
  dropHandlers,
} = files;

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
const contentError = ref('');

// An error goes as soon as what it is about is edited; submitting checks again.
// A text can give the note its title, so it settles a missing one, too.
watch([title, content], () => {
  titleError.value = '';
});
watch(content, () => {
  contentError.value = '';
});

function titleProblem(cleanTitle: string): string {
  if (!cleanTitle) return t('notes.errors.title_missing');
  return cleanTitle.length > NOTE_TITLE_MAX_LENGTH
    ? t('notes.errors.title_too_long', { max: NOTE_TITLE_MAX_LENGTH })
    : '';
}

/** What is saved, or null with the errors of what is wrong with it set. */
function validate() {
  const chosenSubject = subject.validSubject(t('notes.errors.subject_missing'));
  titleError.value = titleProblem(written.value.title);
  contentError.value =
    written.value.content.length > NOTE_CONTENT_MAX_LENGTH
      ? t('notes.errors.content_too_long', { max: NOTE_CONTENT_MAX_LENGTH })
      : '';

  if (titleError.value || contentError.value || !chosenSubject) return null;
  return { ...written.value, subject: chosenSubject };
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

/** What would be lost on closing: text, choices, and a new note's files. */
const hasUnsavedInput = computed(
  () =>
    title.value !== (initial?.title ?? '') ||
    content.value !== (initial?.content ?? '') ||
    subjectOther.value !== subject.opened.name ||
    hasUnsavedNoteChoice(
      {
        subject: subjectSel.value,
        course: courseSel.value,
        lesson: lessonSel.value,
      },
      filledIn,
      { isNew: !initial, ownCourse: subject.ownCourseId.value },
    ) ||
    (!initial && (formFiles.value.length > 0 || filesUploading.value)),
);

const requestCancel = useFormCancel(hasUnsavedInput, () => emit('cancel'));

// Lessons belong to one group, like the subjects.
watch(groupId, () => {
  lessonSel.value = NO_LESSON;
  lessonChosen.value = false;
});

const titleInputRef = ref<{ focus: () => void } | null>(null);
onMounted(() => {
  if (prefill.sharedFiles) void files.addFiles(prefill.sharedFiles);
  else if (prefill.focusTitle) focusWithKeyboard(titleInputRef.value);
  else if (initial) titleInputRef.value?.focus();
});

const formTitle = computed(() =>
  initial ? t('notes.form.edit') : t('notes.form.new'),
);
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
          permission="create_notes"
        />
      </span>
    </template>

    <template #toolbar>
      <h3>{{ formTitle }}</h3>
    </template>

    <template #content>
      <!-- Positioned against the dialog, so it lines the whole card. -->
      <BaseDropOverlay :active="isDragging" class="z-40 rounded-2xl" />

      <BaseFormGroup
        v-if="isMobile && canChooseGroup"
        id="noteGroup"
        :label="t('groups.group')"
      >
        <GroupSelect
          id="noteGroup"
          v-model="groupId"
          permission="create_notes"
          field
        />
      </BaseFormGroup>

      <TaskFormFiles :files="files" />

      <BaseFormGroup
        id="noteTitle"
        :label="t('notes.fields.title.label')"
        :error="titleError"
      >
        <!-- Left empty, it shows the title the note gets from its text. -->
        <BaseInput
          id="noteTitle"
          ref="titleInputRef"
          v-model="title"
          :maxlength="NOTE_TITLE_MAX_LENGTH"
          :placeholder="written.title || t('notes.fields.title.placeholder')"
        />
      </BaseFormGroup>

      <CourseSubjectFields id="noteSubject" :choice="subject" />

      <BaseFormGroup
        v-if="subjectSel && subjectSel !== OTHER_SUBJECT"
        id="noteLesson"
        :label="t('notes.fields.lesson')"
      >
        <BaseSelect
          id="noteLesson"
          :model-value="lessonSel"
          :options="lessonSelectOptions"
          @update:model-value="chooseLesson"
        />
      </BaseFormGroup>

      <BaseFormGroup
        id="noteContent"
        :label="t('notes.fields.content.label')"
        :error="contentError"
      >
        <BaseMarkdownTextarea
          id="noteContent"
          v-model="content"
          rows="6"
          max-rows="14"
          :placeholder="t('notes.fields.content.placeholder')"
        />
      </BaseFormGroup>
    </template>
  </BaseModal>
</template>
