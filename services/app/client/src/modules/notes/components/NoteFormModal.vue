<script setup lang="ts">
import TaskFormFiles from '@/modules/tasks/components/TaskFormFiles.vue';
import { useI18n } from 'vue-i18n';
import { CUSTOM_SUBJECT_MAX_LENGTH } from '@/modules/courses/types';
import GroupSelect from '@/modules/groups/components/GroupSelect.vue';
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
  firstBatch,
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
} = useNoteForm(props.groupId, props.initial, props.prefill ?? {}, emit);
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
        :suggest="firstBatch && !title.trim()"
        :form-files="formFiles"
        :files-uploading="filesUploading"
        :file-upload-error="fileUploadError"
        :can-attach-files="canAttachFiles"
        :can-remove-file="canRemoveFile"
        @pick="pickFiles"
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
