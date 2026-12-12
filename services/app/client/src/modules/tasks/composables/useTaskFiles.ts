import { reactive, ref, type Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { Attachment, Task } from '@/modules/tasks/types';
import { chooseFiles } from '@/modules/tasks/utils/acceptedFiles';
import type { TaskPermissions } from './useTaskPermissions';
import type { useTaskFileUpload } from './useTaskFileUpload';

interface TaskFilesOptions {
  isLoggedIn: Readonly<Ref<boolean>>;
  fileUpload: ReturnType<typeof useTaskFileUpload>;
  permissions: TaskPermissions;
}

/** Adding files to a task and deleting them, and the menu a file opens. */
export function useTaskFiles({
  isLoggedIn,
  fileUpload,
  permissions,
}: TaskFilesOptions) {
  const { t } = useI18n();
  const confirmModal = useConfirmModal();

  const fileMenu = reactive({
    visible: false,
    x: 0,
    y: 0,
    item: null as Task | null,
    file: null as Attachment | null,
  });

  const deletingFile = ref(false);
  const infoFile = ref<Attachment | null>(null);

  function handleFileContextMenu(
    event: MouseEvent,
    task: Task,
    file: Attachment,
  ) {
    if (!isLoggedIn.value) return;
    fileMenu.item = task;
    fileMenu.file = file;
    fileMenu.x = event.clientX;
    fileMenu.y = event.clientY;
    fileMenu.visible = true;
  }

  function openFileInfo() {
    const file = fileMenu.file;
    closeFileMenu();
    if (file) infoFile.value = file;
  }

  function closeFileMenu() {
    fileMenu.visible = false;
    fileMenu.item = null;
    fileMenu.file = null;
  }

  function addFiles(task: Task, files: File[]) {
    void fileUpload.uploadFiles(files, {
      category: task.category,
      held: task.attachments,
      taskId: task.id,
    });
  }

  async function triggerFileUpload(task?: Task) {
    const target = task ?? fileMenu.item;
    if (!target || !permissions.canAttachFiles.value) return;

    closeFileMenu();
    addFiles(target, await chooseFiles());
  }

  function triggerFileDrop(task: Task, files: File[]) {
    if (!files.length || !permissions.canAttachFiles.value) return;
    addFiles(task, files);
  }

  async function triggerFileDelete() {
    const { file, item: task } = fileMenu;
    if (!file || !task || deletingFile.value) return;

    closeFileMenu();

    const isConfirmed = await confirmModal.ask({
      title: t('tasks.confirm_delete_file.title'),
      content: t('tasks.confirm_delete_file.description'),
      submitText: t('common.actions.delete'),
      danger: true,
    });
    if (!isConfirmed) return;

    deletingFile.value = true;
    await fileUpload.removeAttachment(task.id, file.id);
    deletingFile.value = false;
  }

  return {
    fileMenu,
    infoFile,
    closeFileMenu,
    openFileInfo,
    handleFileContextMenu,
    triggerFileUpload,
    triggerFileDrop,
    triggerFileDelete,
  };
}
