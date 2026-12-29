<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import type { CreateNoteDto, UpdateNoteDto } from '@/api/schema';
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
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import {
  NOTE_CONTENT_MAX_LENGTH,
  NOTE_TITLE_MAX_LENGTH,
  NOTE_TOPIC_MAX_LENGTH,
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
import { hasTopic, topicsOf } from '@/modules/notes/utils/shelves';
import TaskFormFiles from '@/modules/tasks/components/TaskFormFiles.vue';
import { useFormFiles } from '@/modules/tasks/composables/useFormFiles';
import { useFormCancel } from '@/shell/composables/useFormCancel';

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

const { t } = useI18n();

const { userGroups } = useGroups();
const groupId = ref(props.groupId);
const library = useNoteLibrary(groupId);

const title = ref(initial?.title ?? prefill.title ?? '');
const topic = ref(initial?.topic ?? prefill.topic ?? '');
const content = ref(initial?.content ?? prefill.content ?? '');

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
  topic: topic.value,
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

/** The topics already used in the course the note goes to. */
const topicSuggestions = computed(() => {
  const chosen = selectedSubject.value;
  const shelf =
    subjectSel.value === OTHER_SUBJECT
      ? library.shelfFor({
          subjectId: null,
          subjectName: subjectOther.value,
          courseId: null,
        })
      : chosen &&
        library.shelfFor({
          subjectId: chosen.id,
          subjectName: chosen.name,
          courseId: courseSel.value || null,
        });
  return topicsOf(shelf?.notes ?? []).slice(0, SUGGESTED_TOPICS);
});

const isTopicChosen = (suggestion: string) =>
  hasTopic({ topic: topic.value }, suggestion);

function chooseTopic(suggestion: string) {
  topic.value = isTopicChosen(suggestion) ? '' : suggestion;
}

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
    if (suggestion.topic && !topic.value && untouched('topic')) {
      topic.value = suggestion.topic;
    }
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
    !filesUploading.value &&
    !formFiles.value.length,
);

const titleError = ref('');
const topicError = ref('');
const contentError = ref('');

// A field's error goes as soon as the field is edited; submitting checks again.
const fieldsOfErrors = [
  [title, titleError],
  [topic, topicError],
  [content, contentError],
] as const;
for (const [field, error] of fieldsOfErrors) {
  watch(field, () => {
    error.value = '';
  });
}

function titleProblem(cleanTitle: string): string {
  if (!cleanTitle) return t('notes.errors.title_missing');
  return cleanTitle.length > NOTE_TITLE_MAX_LENGTH
    ? t('notes.errors.title_too_long', { max: NOTE_TITLE_MAX_LENGTH })
    : '';
}

/** What is saved, or null with the errors of what is wrong with it set. */
function validate() {
  const chosenSubject = subject.validSubject(t('notes.errors.subject_missing'));
  const cleanTitle = title.value.trim();
  const cleanTopic = topic.value.trim();
  const cleanContent = content.value.trim();

  titleError.value = titleProblem(cleanTitle);
  topicError.value =
    cleanTopic.length > NOTE_TOPIC_MAX_LENGTH
      ? t('notes.errors.topic_too_long', { max: NOTE_TOPIC_MAX_LENGTH })
      : '';
  contentError.value =
    cleanContent.length > NOTE_CONTENT_MAX_LENGTH
      ? t('notes.errors.content_too_long', { max: NOTE_CONTENT_MAX_LENGTH })
      : '';

  const hasErrors = titleError.value || topicError.value || contentError.value;
  if (hasErrors || !chosenSubject) return null;

  return {
    title: cleanTitle,
    subject: chosenSubject,
    topic: cleanTopic,
    content: cleanContent,
  };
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
        topic: topic.value,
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
</script>

<template>
  <BaseModal
    :submit-text="
      initial ? t('common.actions.save') : t('common.actions.create')
    "
    :open="open"
    :submit="submit"
    :requirement="!filesUploading"
    :error="submitError"
    :loading="submitting"
    header-actions
    class="outline-2 transition-[outline-color] duration-focus ease-focus"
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
      <BaseDropOverlay :active="isDragging" class="z-40 rounded-2xl" />

      <TaskFormFiles :files="files" />

      <BaseFormGroup
        id="noteTitle"
        :label="t('notes.fields.title.label')"
        required
        :error="titleError"
      >
        <BaseInput
          id="noteTitle"
          ref="titleInputRef"
          v-model="title"
          :maxlength="NOTE_TITLE_MAX_LENGTH"
          :placeholder="t('notes.fields.title.placeholder')"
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
        id="noteTopic"
        :label="t('notes.fields.topic.label')"
        :error="topicError"
      >
        <BaseInput
          id="noteTopic"
          v-model="topic"
          :maxlength="NOTE_TOPIC_MAX_LENGTH"
          :placeholder="t('notes.fields.topic.placeholder')"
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
            size="sm"
            :pressed="isTopicChosen(suggestion)"
            @click="chooseTopic(suggestion)"
          >
            {{ suggestion }}
          </BaseButton>
        </div>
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
