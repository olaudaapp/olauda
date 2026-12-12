<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { Paperclip, Plus, X } from '@lucide/vue';
import { CUSTOM_SUBJECT_MAX_LENGTH } from '@/modules/courses/types';
import GroupSelect from '@/modules/groups/components/GroupSelect.vue';
import TaskFileThumbnail from '@/modules/tasks/components/TaskFileThumbnail.vue';
import { useAddedEntrance } from '@/modules/tasks/composables/useAddedEntrance';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import {
  NOTE_TITLE_MAX_LENGTH,
  NOTE_TOPIC_MAX_LENGTH,
  type Note,
  type NotePrefill,
} from '@/modules/notes/types';
import {
  OTHER_SUBJECT,
  useNoteForm,
} from '@/modules/notes/composables/useNoteForm';

const props = defineProps<{
  groupId: string;
  /** Only for editing. */
  initial?: Note | null;
  /** Only for a new note. */
  prefill?: NotePrefill;
  /** Files picked before opening the form, uploaded right away. */
  initialFiles?: File[];
  local?: boolean;
  open: boolean;
}>();
const emit = defineEmits<{ (e: 'cancel'): void; (e: 'success'): void }>();

const { t } = useI18n();

const {
  groupId,
  canChooseGroup,
  title,
  subjectSel,
  subjectOther,
  courseSel,
  lessonSel,
  chooseLesson,
  lessonSelectOptions,
  topic,
  topicSuggestions,
  isTopicChosen,
  chooseTopic,
  content,
  subjectOptions,
  courseOptions,
  selectedSubjectHasCourses,
  formFiles,
  filesUploading,
  fileUploadError,
  canAttachFiles,
  canRemoveFile,
  pickFiles,
  removeFile,
  isDragging,
  dropHandlers,
  titleError,
  subjectError,
  courseError,
  subjectOtherError,
  topicError,
  contentError,
  submitting,
  submitError,
  submit,
  requestCancel,
  titleInputRef,
} = useNoteForm(
  props.groupId,
  props.initial,
  props.prefill ?? {},
  emit,
  props.initialFiles,
);

const fileEntrance = useAddedEntrance(
  computed(() => formFiles.value.map((file) => file.id)),
);

const fileViewerModal = useFileViewerModal();

// The viewer grows out of the tile it was opened from and shrinks back into
// it, so it has to find that tile again, also after paging to another file.
function fileTile(index: number) {
  return document.querySelector<HTMLElement>(
    `[data-note-form-files] [data-file-index="${index}"]`,
  );
}

function openFile(index: number) {
  fileViewerModal.show(formFiles.value, index, fileTile);
}
</script>

<template>
  <BaseModal
    :open="open"
    :submit="submit"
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

      <BaseFormGroup
        v-if="canAttachFiles || formFiles.length"
        id="noteFiles"
        :error="fileUploadError"
      >
        <BaseLabel v-if="formFiles.length" for="noteFiles">{{
          t('tasks.fields.files')
        }}</BaseLabel>
        <BaseRow id="noteFiles" data-note-form-files>
          <div
            v-for="(file, idx) in formFiles"
            :key="file.id"
            :data-file-index="idx"
            class="relative size-32 rounded-xl overflow-hidden bg-ghost-hover"
            :class="{ 'animate-enter': fileEntrance.isEntering(file.id) }"
            @animationend="fileEntrance.handleEntranceEnd($event, file.id)"
          >
            <button
              type="button"
              class="block w-full h-full cursor-pointer bg-transparent"
              @click="openFile(idx)"
            >
              <TaskFileThumbnail :file="file" />
            </button>

            <div v-if="canRemoveFile(file)" class="absolute top-1 right-1">
              <BaseButton
                type="button"
                variant="danger"
                :icon="X"
                size="xs"
                :aria-label="t('common.actions.delete')"
                @click="removeFile(file)"
              />
            </div>
          </div>

          <BaseTooltip
            v-if="canAttachFiles"
            :content="t('tasks.actions.add_files')"
            placement="right"
          >
            <button
              v-if="formFiles.length"
              type="button"
              :disabled="filesUploading"
              :aria-label="t('tasks.actions.add_files')"
              class="relative flex justify-center items-center size-32 rounded-xl cursor-pointer hover:bg-ghost-hover active:bg-ghost-hover touch-target"
              @click="pickFiles"
            >
              <BaseSpinner v-if="filesUploading" size="32" />
              <Plus v-else :size="32" />
            </button>
            <BaseButton
              v-else
              type="button"
              :disabled="filesUploading"
              variant="ghost"
              :loading="filesUploading"
              :icon="Paperclip"
              :aria-label="t('tasks.actions.add_files')"
              @click="pickFiles"
            />
          </BaseTooltip>
        </BaseRow>
      </BaseFormGroup>
    </template>

    <template #action-text>
      {{ initial ? t('common.actions.save') : t('common.actions.create') }}
    </template>
  </BaseModal>
</template>
