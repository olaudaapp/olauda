<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { Camera, FileUp, Paperclip, Plus, X } from '@lucide/vue';
import type { TaskFile } from '@/modules/tasks/types';
import { useAddedEntrance } from '@/modules/tasks/composables/useAddedEntrance';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import TaskFileThumbnail from './TaskFileThumbnail.vue';

const props = defineProps<{
  editing: boolean;
  suggest: boolean;
  formFiles: TaskFile[];
  filesUploading: boolean;
  fileUploadError: string;
  canAttachFiles: boolean;
  canRemoveFile: (file: TaskFile) => boolean;
}>();
const emit = defineEmits<{
  pick: [source?: 'camera'];
  remove: [file: TaskFile];
}>();
const { t } = useI18n();
const tiles = useTemplateRef('tiles');

const fileEntrance = useAddedEntrance(
  computed(() => props.formFiles.map((file) => file.id)),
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
  fileViewerModal.show(props.formFiles, index, fileTile);
}
</script>
<template>
  <BaseFormGroup
    v-if="canAttachFiles || formFiles.length"
    id="attachments"
    :error="fileUploadError"
  >
    <BaseLabel v-if="formFiles.length" for="attachments">{{
      t('tasks.fields.files')
    }}</BaseLabel>
    <div
      v-if="!editing && !formFiles.length && canAttachFiles"
      class="relative"
    >
      <button
        type="button"
        :disabled="filesUploading"
        class="flex w-full min-h-32 pointer-coarse:px-14 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-accent/40 bg-accent/5 p-4 transition-colors hover:bg-accent/10 cursor-pointer"
        @click="emit('pick')"
      >
        <BaseSpinner v-if="filesUploading" size="24" />
        <FileUp v-else class="text-accent mb-1" :size="26" />
        <span class="font-semibold">{{
          filesUploading
            ? t('tasks.files.uploading')
            : t('tasks.actions.add_files')
        }}</span>
        <span v-if="suggest && !filesUploading" class="text-sm opacity-70">{{
          t('groups.upload.hint')
        }}</span>
      </button>
      <button
        v-if="!filesUploading"
        type="button"
        class="absolute right-2 top-2 hidden pointer-coarse:flex size-10 items-center justify-center rounded-full bg-ghost-hover text-accent"
        :aria-label="t('groups.actions.take_photo')"
        @click="emit('pick', 'camera')"
      >
        <Camera :size="20" />
      </button>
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
              @click="emit('remove', file)"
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
            @click="emit('pick')"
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
            @click="emit('pick')"
          />
        </BaseTooltip>
      </BaseRow>
    </div>
  </BaseFormGroup>
</template>
