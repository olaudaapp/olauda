import { onScopeDispose, ref } from 'vue';
import type { FileDraft } from '@/modules/groups/composables/useFileDraft';
import type { Task, TaskFile } from '@/modules/tasks/types';
import {
  chooseFiles,
  isAcceptedFile,
  isImageFile,
  scanDocuments,
} from '@/modules/tasks/utils/acceptedFiles';
import type { AttachmentTarget, AttachmentUpload } from './useAttachmentUpload';
import { useFileDrop } from './useFileDrop';
import type { TaskPermissions } from './useTaskPermissions';

/** A file on its way up, shown from the device. */
interface PendingFile {
  id: string;
  name: string;
  /** Only images can be drawn before the server has read them. */
  pictureUrl: string | null;
}

interface FormFilesOptions {
  /** What is edited, whose files change at once; missing for something new. */
  initial?: Pick<Task, 'id' | 'createdBy' | 'attachments'> | null;
  permissions: Pick<TaskPermissions, 'canAttachFiles' | 'canDeleteFile'>;
  /** Fills in the form from the first files of something new. */
  draft: FileDraft;
  upload: Omit<AttachmentUpload, 'uploadFiles'> & {
    uploadFiles: (
      files: File[],
      target: AttachmentTarget,
    ) => Promise<TaskFile[]>;
  };
}

/**
 * The files in a form: those of what it edits, or the uploads something new
 * gets once it is created. They are picked, scanned or dropped on the form.
 */
export function useFormFiles({
  initial,
  permissions: { canAttachFiles, canDeleteFile },
  draft,
  upload: { uploading, uploadError, uploadFiles, removingId, removeAttachment },
}: FormFilesOptions) {
  const formFiles = ref<TaskFile[]>([...(initial?.attachments ?? [])]);

  const pendingFiles = ref<PendingFile[]>([]);

  function showPending(files: File[]) {
    pendingFiles.value = files.filter(isAcceptedFile).map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      pictureUrl: isImageFile(file) ? URL.createObjectURL(file) : null,
    }));
  }

  function clearPending() {
    for (const { pictureUrl } of pendingFiles.value) {
      if (pictureUrl) URL.revokeObjectURL(pictureUrl);
    }
    pendingFiles.value = [];
  }
  onScopeDispose(clearPending);

  // uploadFiles filters unsupported types and enforces the size and quota limits.
  async function addFiles(files: File[]) {
    if (uploading.value || !files.length || !canAttachFiles.value) return;
    showPending(files);
    try {
      const added = await uploadFiles(files, {
        draft: draft.begin(),
        held: formFiles.value,
        ownerId: initial?.id,
        onFileUpdated: (updated) => {
          formFiles.value = formFiles.value.map((file) =>
            file.id === updated.id ? updated : file,
          );
        },
      });
      draft.finish(added.length);
      formFiles.value = [...formFiles.value, ...added];
    } finally {
      clearPending();
    }
  }

  const pickFiles = async () => addFiles(await chooseFiles());
  const scanFiles = async () => addFiles(await scanDocuments());

  /** Files of something new are only the form's until it is created. */
  const canRemoveFile = (file: TaskFile) =>
    !initial || ('createdBy' in file && canDeleteFile(initial, file));

  async function removeFile({ id }: TaskFile) {
    const removed = !initial || (await removeAttachment(initial.id, id));
    if (removed) {
      formFiles.value = formFiles.value.filter((file) => file.id !== id);
    }
  }

  const { isDragOver, handlers: dropHandlers } = useFileDrop(
    (files) => void addFiles(files),
    { enabled: canAttachFiles },
  );

  return {
    isEditing: !!initial,
    formFiles,
    pendingFiles,
    uploading,
    uploadError,
    canAttachFiles,
    addFiles,
    pickFiles,
    scanFiles,
    canRemoveFile,
    removingId,
    removeFile,
    isDragOver,
    dropHandlers,
  };
}

export type FormFiles = ReturnType<typeof useFormFiles>;
