<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  CloseIcon,
  DocumentIcon,
  FilesIcon,
  PlusIcon,
  ScanIcon,
} from '@/common/icons';
import type { FormFiles } from '@/modules/tasks/composables/useFormFiles';
import { canScanDocuments } from '@/modules/tasks/utils/acceptedFiles';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import { aspectRatio, withWholePreview } from '@/modules/tasks/utils/taskFiles';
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
  pendingFiles,
  uploading,
  uploadError,
  canAttachFiles,
  pickFiles,
  scanFiles,
  canRemoveFile,
  removingId,
  removeFile,
} = props.files;
const row = useTemplateRef('row');

const shownFiles = computed(() => formFiles.value.map(withWholePreview));
const hasFiles = computed(
  () => formFiles.value.length + pendingFiles.value.length > 0,
);

/** An upright A4 page, until the picture says otherwise. */
const PAGE_RATIO = 1 / Math.SQRT2;
/** Beyond these a screenshot or a panorama is cut, to stay recognizable. */
const MIN_RATIO = 0.5;
const MAX_RATIO = 2;

/** By file, for those the server knows no size of. */
const loadedRatios = ref<Record<string, number>>({});

function onPictureLoad({ target }: Event, id: string) {
  if (!(target instanceof HTMLImageElement) || !target.naturalHeight) return;
  loadedRatios.value[id] = target.naturalWidth / target.naturalHeight;
}

function tileStyle(id: string, known: number | null = null) {
  const ratio = known ?? loadedRatios.value[id] ?? PAGE_RATIO;
  return { aspectRatio: Math.min(Math.max(ratio, MIN_RATIO), MAX_RATIO) };
}

// Files added to others join at the end, which may be out of sight. Their
// pictures widen the row once they have loaded.
watch(
  [() => pendingFiles.value.length, loadedRatios],
  ([pending]) => {
    if (pending && formFiles.value.length)
      row.value?.scrollTo({ left: row.value.scrollWidth });
  },
  { flush: 'post', deep: true },
);

const ADD_BUTTON =
  'grid w-full flex-1 place-items-center rounded-xl bg-ghost-hover transition-hover enabled:hover:bg-ghost-press enabled:active:bg-ghost-press disabled:opacity-50';

const fileViewerModal = useFileViewerModal();

// The viewer grows out of the tile it was opened from and shrinks back into
// it, so it has to find that tile again, also after paging to another file.
function fileTile(index: number) {
  return (
    row.value?.querySelector<HTMLElement>(`[data-file-index="${index}"]`) ??
    null
  );
}

function openFile(index: number) {
  fileViewerModal.show(shownFiles.value, index, fileTile);
}
</script>
<template>
  <BaseFormGroup
    v-if="canAttachFiles || hasFiles"
    id="attachments"
    :error="error || uploadError"
  >
    <!-- The whole area picks files for the pointer; its button serves the
         keyboard and screen readers, so the area itself takes no focus. -->
    <div
      v-if="!isEditing && !hasFiles && canAttachFiles"
      class="flex w-full min-h-32 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl bg-ghost-hover p-4 transition-hover hover:bg-ghost-press active:bg-ghost-press"
      @click="pickFiles"
    >
      <button
        type="button"
        class="flex flex-col items-center gap-1"
        @click.stop="pickFiles"
      >
        <FilesIcon class="mb-1" :size="26" />
        <span class="font-semibold">{{ t('tasks.actions.add_files') }}</span>
      </button>
      <BaseButton
        v-if="canScanDocuments"
        size="sm"
        surface
        :icon="ScanIcon"
        @click.stop="scanFiles"
      >
        {{ t('tasks.actions.scan_documents') }}
      </BaseButton>
    </div>
    <!-- One row: what adds files keeps its place, only the files scroll. -->
    <div
      v-else-if="hasFiles"
      id="attachments"
      class="flex h-28 gap-2"
      role="group"
      :aria-label="t('tasks.fields.files')"
    >
      <div v-if="canAttachFiles" class="flex w-20 shrink-0 flex-col gap-2">
        <button
          type="button"
          :disabled="uploading"
          :aria-label="t('tasks.actions.add_files')"
          :class="ADD_BUTTON"
          @click="pickFiles"
        >
          <PlusIcon :size="24" />
        </button>
        <button
          v-if="canScanDocuments"
          type="button"
          :disabled="uploading"
          :aria-label="t('tasks.actions.scan_documents')"
          :class="ADD_BUTTON"
          @click="scanFiles"
        >
          <ScanIcon :size="24" />
        </button>
      </div>

      <!-- Runs to the edge of the dialog. Scrolled, it cuts files off with
           their own corners. -->
      <div
        ref="row"
        class="-mr-4 flex min-w-0 flex-1 gap-2 overflow-x-auto scrollbar-hide rounded-l-xl pr-4"
      >
        <div
          v-for="(file, idx) in shownFiles"
          :key="file.id"
          :data-file-index="idx"
          class="relative h-full shrink-0 overflow-hidden rounded-xl bg-ghost-hover"
          :style="tileStyle(file.id, aspectRatio(file))"
          @load.capture="onPictureLoad($event, file.id)"
        >
          <button
            type="button"
            :aria-label="file.name ?? undefined"
            class="block size-full rounded-xl bg-transparent focus-visible:-outline-offset-2"
            @click="openFile(idx)"
          >
            <TaskFileThumbnail :file="file" :show-badge="false" />
          </button>
          <!-- A white page would have no edge on a white dialog. -->
          <span
            class="pointer-events-none absolute inset-0 rounded-xl border border-ghost-border"
          ></span>

          <div v-if="canRemoveFile(file)" class="absolute top-1 right-1">
            <BaseButton
              variant="glass"
              :icon="CloseIcon"
              size="xs"
              :loading="file.id === removingId"
              :aria-label="t('common.actions.delete')"
              @click="removeFile(file)"
            />
          </div>
        </div>

        <div
          v-for="file in pendingFiles"
          :key="file.id"
          class="relative flex h-full shrink-0 animate-enter items-center justify-center overflow-hidden rounded-xl bg-ghost-hover"
          :style="tileStyle(file.id)"
          :title="file.name"
        >
          <img
            v-if="file.pictureUrl"
            :src="file.pictureUrl"
            alt=""
            class="absolute inset-0 size-full object-cover"
            @load="onPictureLoad($event, file.id)"
          />
          <DocumentIcon
            v-else
            class="absolute top-3 text-on-ghost-muted"
            :size="20"
          />
          <span class="relative isolate grid size-8 place-items-center">
            <BaseGlass class="-z-1" :refraction="false" />
            <BaseSpinner size="18" />
          </span>
        </div>
      </div>
    </div>
    <BaseRow v-else id="attachments">
      <BaseTooltip :content="t('tasks.actions.add_files')" placement="right">
        <BaseButton
          :icon="FilesIcon"
          :aria-label="t('tasks.actions.add_files')"
          @click="pickFiles"
        />
      </BaseTooltip>
      <BaseButton
        v-if="canScanDocuments"
        :icon="ScanIcon"
        :aria-label="t('tasks.actions.scan_documents')"
        @click="scanFiles"
      />
    </BaseRow>
  </BaseFormGroup>
</template>
