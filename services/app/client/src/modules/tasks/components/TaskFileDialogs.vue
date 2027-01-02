<script setup lang="ts" generic="T extends AttachmentHolder">
import { computed, defineAsyncComponent } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { useMountedOnceOpened } from '@/common/composables/useMountedOnceOpened';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import type {
  AttachmentHolder,
  useAttachments,
} from '@/modules/tasks/composables/useAttachments';
import type { Attachment } from '@/modules/tasks/types';
import TaskFileInfoModal from './TaskFileInfoModal.vue';
import TaskFileMenu from './TaskFileMenu.vue';

const TaskReportModal = defineAsyncComponent(
  () => import('./TaskReportModal.vue'),
);

const props = defineProps<{
  files: ReturnType<typeof useAttachments<T>>;
  canAttachFiles: boolean;
  canDeleteFile: (holder: T, file: Attachment) => boolean;
}>();

const { t } = useI18n();
const { user } = storeToRefs(useUserStore());
const { fileMenu, infoFile, reportDialog } = props.files;
const {
  isOpen: isReporting,
  isSending,
  category,
  reason,
  submit,
  cancel,
} = reportDialog;

const canDelete = computed(() => {
  const { holder, file } = fileMenu;
  return !!holder && !!file && props.canDeleteFile(holder, file);
});

const reportMounted = useMountedOnceOpened(() => isReporting.value);
</script>

<!-- The menu a file opens and the dialogs that menu leads to, for the page that
     owns the files. They show above the file viewer, which opens it too. -->
<template>
  <TaskFileMenu
    :visible="fileMenu.visible"
    :x="fileMenu.x"
    :y="fileMenu.y"
    :can-upload="canAttachFiles"
    :can-report="!fileMenu.holder?.private"
    :can-delete="canDelete"
    @upload="files.pickFiles()"
    @info="files.openFileInfo"
    @report="files.reportFile"
    @delete="files.deleteFile"
    @cancel="files.closeFileMenu"
  />

  <TaskFileInfoModal
    :open="!!infoFile"
    :file="infoFile"
    :is-super-admin="user?.role === 'superadmin'"
    @cancel="infoFile = null"
  />

  <TaskReportModal
    v-if="reportMounted"
    v-model:category="category"
    v-model:reason="reason"
    :open="isReporting"
    :loading="isSending"
    :title="t('tasks.files.report.title')"
    :action-text="t('tasks.actions.report_file')"
    elevated
    @confirm="submit"
    @cancel="cancel"
  />
</template>
