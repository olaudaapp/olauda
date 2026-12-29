<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { FileUp, Paperclip, Plus, ScanText, X } from '@lucide/vue';
import type { FormFiles } from '@/modules/tasks/composables/useFormFiles';
import { canScanDocuments } from '@/modules/tasks/utils/acceptedFiles';
import { useAddedEntrance } from '@/modules/tasks/composables/useAddedEntrance';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import TaskFileThumbnail from './TaskFileThumbnail.vue';

const props = defineProps<{
  files: FormFiles;
  /** Shown before what went wrong with the last upload. */
  error?: string;
}>();

const { t } = useI18n();
const {
  isEditing,
  formFiles,
  uploading,
  uploadError,
  canAttachFiles,
  pickFiles,
  scanFiles,
  canRemoveFile,
  removingId,
  removeFile,
} = props.files;
const tiles = useTemplateRef('tiles');

/** Where the files being uploaded came from, so that button shows the spinner. */
const source = ref<'pick' | 'scan'>('pick');

function add(from: 'pick' | 'scan') {
  source.value = from;
  void (from === 'scan' ? scanFiles() : pickFiles());
}

const fileEntrance = useAddedEntrance(
  computed(() => formFiles.value.map((file) => file.id)),
);

const fileViewerModal = useFileViewerModal();

// The viewer grows out of the tile it was opened from and shrinks back into
// it, so it has to find that tile again, also after paging to another file.
function fileTile(index: number) {
  return (
    tiles.value?.querySelector<HTMLElement>(`[data-file-index="${index}"]`) ??
    null
  );
}

function openFile(index: number) {
  fileViewerModal.show(formFiles.value, index, fileTile);
}
</script>
<template>
  <BaseFormGroup
    v-if="canAttachFiles || formFiles.length"
    id="attachments"
    :error="error || uploadError"
  >
    <BaseLabel v-if="formFiles.length" for="attachments">{{
      t('tasks.fields.files')
    }}</BaseLabel>
    <!-- The whole area picks files for the pointer; its button serves the
         keyboard and screen readers, so the area itself takes no focus. -->
    <div
      v-if="!isEditing && !formFiles.length && canAttachFiles"
      class="flex w-full min-h-32 flex-col items-center justify-center gap-3 rounded-xl bg-ghost-hover p-4 transition-hover hover:bg-ghost-press active:bg-ghost-press"
      :class="uploading ? 'pointer-events-none' : 'cursor-pointer'"
      @click="add('pick')"
    >
      <button
        type="button"
        :disabled="uploading"
        class="flex flex-col items-center gap-1"
        @click.stop="add('pick')"
      >
        <BaseSpinner
          v-if="uploading && source === 'pick'"
          size="24"
          class="mb-1"
        />
        <FileUp v-else class="mb-1" :size="26" />
        <span class="font-semibold">{{
          uploading && source === 'pick'
            ? t('tasks.files.uploading')
            : t('tasks.actions.add_files')
        }}</span>
      </button>
      <BaseButton
        v-if="canScanDocuments"
        size="sm"
        surface
        :icon="ScanText"
        :loading="uploading && source === 'scan'"
        :disabled="uploading"
        @click.stop="add('scan')"
      >
        {{ t('tasks.actions.scan_documents') }}
      </BaseButton>
    </div>
    <div v-else ref="tiles">
      <BaseRow id="attachments">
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
            :aria-label="file.name ?? undefined"
            class="block size-full bg-transparent"
            @click="openFile(idx)"
          >
            <TaskFileThumbnail :file="file" />
          </button>

          <div v-if="canRemoveFile(file)" class="absolute top-1 right-1">
            <BaseButton
              variant="danger"
              :icon="X"
              size="xs"
              :loading="file.id === removingId"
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
            :disabled="uploading"
            :aria-label="t('tasks.actions.add_files')"
            class="relative flex justify-center items-center size-32 rounded-xl hover-fill touch-target"
            @click="add('pick')"
          >
            <BaseSpinner v-if="uploading && source === 'pick'" size="32" />
            <Plus v-else :size="32" />
          </button>
          <BaseButton
            v-else
            :disabled="uploading"
            variant="ghost"
            :loading="uploading && source === 'pick'"
            :icon="Paperclip"
            :aria-label="t('tasks.actions.add_files')"
            @click="add('pick')"
          />
        </BaseTooltip>
        <template v-if="canAttachFiles && canScanDocuments">
          <button
            v-if="formFiles.length"
            type="button"
            :disabled="uploading"
            :aria-label="t('tasks.actions.scan_documents')"
            class="relative flex justify-center items-center size-32 rounded-xl hover-fill touch-target"
            @click="add('scan')"
          >
            <BaseSpinner v-if="uploading && source === 'scan'" size="32" />
            <ScanText v-else :size="32" />
          </button>
          <BaseButton
            v-else
            :disabled="uploading"
            variant="ghost"
            :loading="uploading && source === 'scan'"
            :icon="ScanText"
            :aria-label="t('tasks.actions.scan_documents')"
            @click="add('scan')"
          />
        </template>
      </BaseRow>
    </div>
  </BaseFormGroup>
</template>
