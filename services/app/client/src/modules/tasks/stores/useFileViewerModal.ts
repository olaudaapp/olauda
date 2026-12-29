import { defineStore } from 'pinia';
import { useModalState } from '@/common/composables/useModalState';
import type { TaskFile } from '@/modules/tasks/types';

interface FileViewerPayload {
  files: TaskFile[];
  initialIndex: number;
  /**
   * Resolves the grid tile a file was opened from, so the viewer can grow
   * out of it and shrink back into it.
   */
  origin: ((index: number) => HTMLElement | null) | null;
  /**
   * Opens the context menu of the file on show. The page that owns the files
   * sets it, because the viewer only knows the file, not what can be done
   * with it.
   */
  menu: ((event: MouseEvent, index: number) => void) | null;
}

export const useFileViewerModal = defineStore('file-viewer-modal', () => {
  const modal = useModalState<FileViewerPayload>();

  function show(
    files: TaskFile[],
    initialIndex = 0,
    origin: FileViewerPayload['origin'] = null,
    menu: FileViewerPayload['menu'] = null,
  ) {
    modal.open({ files, initialIndex, origin, menu });
  }

  return { ...modal, show };
});
