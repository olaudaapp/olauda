<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import type { Task, TaskCategory, TaskPrefill } from '@/modules/tasks/types';
import { X, Plus, Paperclip } from '@lucide/vue';
import {
  OTHER_SUBJECT,
  useTaskForm,
} from '@/modules/tasks/composables/useTaskForm';
import { useAddedEntrance } from '@/modules/tasks/composables/useAddedEntrance';
import { CUSTOM_SUBJECT_MAX_LENGTH } from '@/modules/courses/types';
import GroupSelect from '@/modules/groups/components/GroupSelect.vue';
import TaskFileThumbnail from './TaskFileThumbnail.vue';
import TaskMeta from './TaskMeta.vue';
import TaskPreview from './TaskPreview.vue';

const { t } = useI18n();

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

const {
  groupId,
  canChooseGroup,
  categoryTabItems,
  activeCategory,
  selectedType,
  availableTypes,
  toggleType,
  formFiles,
  filesUploading,
  fileUploadError,
  fileQuotaError,
  pickFiles,
  removeFile,
  isDragging,
  dropHandlers,
  canAttachFiles,
  canRemoveFile,
  title,
  subjectSel,
  subjectOther,
  description,
  courseSel,
  titleError,
  subjectError,
  courseError,
  subjectOtherError,
  descriptionError,
  dueDateError,
  dueLocal,
  minDateKey,
  maxDateKey,
  submitting,
  submitError,
  subjectOptions,
  selectedSubjectHasCourses,
  courseOptions,
  submit,
  titleInputRef,
  showDoubleTaskConfirm,
  doubleTaskOriginalItem,
  confirmDoubleTaskSubmit,
  viewExisting,
  doubleTaskConfirmMessage,
  requestCancel,
} = useTaskForm(
  props.groupId,
  props.initial,
  props.initialCategory,
  props.prefill ?? {},
  emit,
);

const fileEntrance = useAddedEntrance(
  computed(() => formFiles.value.map((file) => file.id)),
);

const fileViewerModal = useFileViewerModal();

// The viewer grows out of the tile it was opened from and shrinks back into
// it, so it has to find that tile again, also after paging to another file.
function fileTile(index: number) {
  return document.querySelector<HTMLElement>(
    `[data-task-form-files] [data-file-index="${index}"]`,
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
          @change="(id) => (activeCategory = id as TaskCategory)"
        />
      </BaseFormGroup>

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

      <BaseFormGroup id="dueDate" :error="dueDateError">
        <BaseLabel for="dueDate" required>{{
          activeCategory === 'exam'
            ? t('tasks.fields.date')
            : t('tasks.fields.due_date')
        }}</BaseLabel>
        <BaseDatePicker
          id="dueDate"
          v-model="dueLocal"
          :min="minDateKey"
          :max="maxDateKey"
          shortcuts
          :aria-describedby="dueDateError ? 'dueDate-error' : undefined"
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

      <BaseFormGroup
        v-if="canAttachFiles || formFiles.length"
        id="files"
        :error="fileQuotaError || fileUploadError"
      >
        <BaseLabel v-if="formFiles.length" for="files">{{
          t('tasks.fields.files')
        }}</BaseLabel>
        <BaseRow id="files" data-task-form-files>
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

  <BaseModal
    :open="showDoubleTaskConfirm"
    sheet
    :submit="viewExisting"
    :cancel="confirmDoubleTaskSubmit"
    :loading="submitting"
    @cancel="showDoubleTaskConfirm = false"
  >
    <template #title>
      {{ t('tasks.confirm_duplicate.title') }}
    </template>

    <template #content>
      <p class="mt-0! mb-4!">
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
            :group-id="groupId"
            show-category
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
