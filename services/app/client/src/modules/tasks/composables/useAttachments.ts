import { ref, shallowReactive, type Ref } from 'vue';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import type { Attachment } from '@/modules/tasks/types';
import { chooseFiles } from '@/modules/tasks/utils/acceptedFiles';
import { useReportDialog, type Report } from './useReportDialog';

/** What files are attached to, such as a task or a note. */
export interface AttachmentHolder {
  id: string;
  attachments: Attachment[];
  /** Nobody else sees it, as only a task can be. */
  private?: boolean;
}

interface AttachmentsOptions<T> {
  canAttachFiles: Readonly<Ref<boolean>>;
  uploadFiles: (files: File[], holder: T) => Promise<unknown>;
  /** Resolves true once the file is gone. */
  removeAttachment: (
    holderId: string,
    attachmentId: string,
  ) => Promise<boolean>;
  /** Reports the file without the rest of the task or note. */
  reportAttachment: (
    holderId: string,
    attachmentId: string,
    report: Report,
  ) => Promise<unknown>;
}

/**
 * Adding files to a task or note, showing, reporting and deleting them, and
 * the menu a file opens.
 */
export function useAttachments<T extends AttachmentHolder>({
  canAttachFiles,
  uploadFiles,
  removeAttachment,
  reportAttachment,
}: AttachmentsOptions<T>) {
  const fileViewerModal = useFileViewerModal();

  /** Closed, it keeps its file, so its entries stay as they are on the way out. */
  const fileMenu = shallowReactive({
    visible: false,
    x: 0,
    y: 0,
    holder: null as T | null,
    file: null as Attachment | null,
  });
  const infoFile = ref<Attachment | null>(null);
  const reportDialog = useReportDialog<{ holder: T; file: Attachment }>({
    send: ({ holder, file }, report) =>
      reportAttachment(holder.id, file.id, report),
    messages: {
      success: 'tasks.success.report_file',
      error: 'tasks.errors.report_file',
    },
  });

  function openFileMenu(event: MouseEvent, holder: T, file: Attachment) {
    fileMenu.holder = holder;
    fileMenu.file = file;
    fileMenu.x = event.clientX;
    fileMenu.y = event.clientY;
    fileMenu.visible = true;
  }

  function closeFileMenu() {
    fileMenu.visible = false;
  }

  function openFileInfo() {
    closeFileMenu();
    infoFile.value = fileMenu.file;
  }

  function reportFile() {
    const { holder, file } = fileMenu;
    if (!holder || !file) return;
    closeFileMenu();
    reportDialog.open({ holder, file });
  }

  function addFiles(holder: T, files: File[]) {
    if (!files.length || !canAttachFiles.value) return;
    void uploadFiles(files, holder);
  }

  /** Adds to what the menu's file belongs to, unless told otherwise. */
  async function pickFiles(holder = fileMenu.holder) {
    if (!holder || !canAttachFiles.value) return;
    closeFileMenu();
    addFiles(holder, await chooseFiles());
  }

  async function deleteFile() {
    const { holder, file } = fileMenu;
    if (!holder || !file) return;
    closeFileMenu();
    if (await removeAttachment(holder.id, file.id)) {
      dropFromViewer(holder, file.id);
    }
  }

  /** The viewer was handed the files as they were, so it gets what is left. */
  function dropFromViewer(holder: T, fileId: string) {
    const index =
      fileViewerModal.payload?.files.findIndex(({ id }) => id === fileId) ?? -1;
    if (!fileViewerModal.isOpen || index < 0) return;

    const attachments = holder.attachments.filter(({ id }) => id !== fileId);
    // Closed with its files still in it, so there is something to fade out.
    if (!attachments.length) fileViewerModal.close();
    else openFile({ ...holder, attachments }, index);
  }

  // The viewer grows out of the tile it was opened from and shrinks back into
  // it, so it has to find that tile again, also after paging to another file.
  const fileTile = (holderId: string, index: number) =>
    document.querySelector<HTMLElement>(
      `[data-task-files="${CSS.escape(holderId)}"] [data-file-index="${index}"]`,
    );

  function openFile(holder: T, index: number) {
    fileViewerModal.show(
      holder.attachments,
      index,
      (tileIndex) => fileTile(holder.id, tileIndex),
      // The viewer carries no context of its own, so it is handed the same menu
      // the tiles open on a right click, bound to the file it is showing.
      (event, fileIndex) => {
        const file = holder.attachments[fileIndex];
        if (file) openFileMenu(event, holder, file);
      },
    );
  }

  return {
    fileMenu,
    openFileMenu,
    closeFileMenu,
    infoFile,
    openFileInfo,
    reportDialog,
    reportFile,
    openFile,
    addFiles,
    pickFiles,
    deleteFile,
  };
}
