import { reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { chooseFiles } from '@/modules/tasks/utils/acceptedFiles';
import type { Attachment } from '@/modules/tasks/types';
import type { Note } from '@/modules/notes/types';
import type { NoteFileUpload } from './useNoteFileUpload';
import type { NotePermissions } from './useNotePermissions';

/** Adding files to an opened note and deleting them, and the menu a file opens. */
export function useNoteFiles(
  fileUpload: NoteFileUpload,
  permissions: NotePermissions,
) {
  const { t } = useI18n();
  const confirmModal = useConfirmModal();

  const fileMenu = reactive({
    visible: false,
    x: 0,
    y: 0,
    note: null as Note | null,
    file: null as Attachment | null,
  });

  const deletingFile = ref(false);
  const infoFile = ref<Attachment | null>(null);

  function openFileMenu(event: MouseEvent, note: Note, file: Attachment) {
    Object.assign(fileMenu, {
      note,
      file,
      x: event.clientX,
      y: event.clientY,
      visible: true,
    });
  }

  function closeFileMenu() {
    Object.assign(fileMenu, { visible: false, note: null, file: null });
  }

  function openFileInfo() {
    const file = fileMenu.file;
    closeFileMenu();
    if (file) infoFile.value = file;
  }

  function addFiles(note: Note, files: File[]) {
    if (!files.length || !permissions.canAttachFiles.value) return;
    void fileUpload.uploadFiles(files, {
      held: note.attachments,
      noteId: note.id,
    });
  }

  async function pickFiles(note?: Note) {
    const target = note ?? fileMenu.note;
    if (!target || !permissions.canAttachFiles.value) return;
    closeFileMenu();
    addFiles(target, await chooseFiles());
  }

  async function deleteFile() {
    const { file, note } = fileMenu;
    if (!file || !note || deletingFile.value) return;
    closeFileMenu();

    const isConfirmed = await confirmModal.ask({
      title: t('tasks.confirm_delete_file.title'),
      content: t('tasks.confirm_delete_file.description'),
      submitText: t('common.actions.delete'),
      danger: true,
    });
    if (!isConfirmed) return;

    deletingFile.value = true;
    await fileUpload.removeAttachment(note.id, file.id);
    deletingFile.value = false;
  }

  return {
    fileMenu,
    infoFile,
    openFileMenu,
    closeFileMenu,
    openFileInfo,
    addFiles,
    pickFiles,
    deleteFile,
  };
}
