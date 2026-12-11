import type { MaybeRefOrGetter } from 'vue';
import api, { unwrap } from '@/api/client';
import type { Upload } from '@/api/files';
import { queryClient } from '@/api/queryClient';
import type { TaskFile } from '@/modules/tasks/types';
import {
  useAttachmentUpload,
  type AttachmentOwner,
} from '@/modules/tasks/composables/useAttachmentUpload';
import { noteKeys } from '@/modules/notes/utils/noteQueries';

const NOTE_ATTACHMENTS: AttachmentOwner = {
  attach: (groupId, noteId, assetId) =>
    unwrap(
      api.POST('/groups/{group_id}/notes/{id}/attachments', {
        params: { path: { group_id: groupId, id: noteId } },
        body: { assetId },
      }),
    ),
  detach: (groupId, noteId, attachmentId) =>
    unwrap(
      api.DELETE('/groups/{group_id}/notes/{id}/attachments/{attachment_id}', {
        params: {
          path: { group_id: groupId, id: noteId, attachment_id: attachmentId },
        },
      }),
    ),
  // Lists show a note's first file and how many it has.
  invalidate: (groupId) =>
    queryClient.invalidateQueries({ queryKey: noteKeys.all(groupId) }),
  quotaMessages: {
    own: {
      reached: 'notes.errors.own_quota_reached',
      exceeded: 'notes.errors.own_quota_exceeded',
    },
    total: {
      reached: 'notes.errors.note_quota_reached',
      exceeded: 'notes.errors.note_quota_exceeded',
    },
  },
};

/** Uploads files for notes of `groupId` and removes attachments again. */
export function useNoteFileUpload(groupId: MaybeRefOrGetter<string>) {
  const upload = useAttachmentUpload(groupId, NOTE_ATTACHMENTS);

  /** Missing `noteId` keeps the uploads for a note not created yet. */
  function uploadFiles(
    files: File[],
    {
      held,
      noteId,
      onFileUpdated,
    }: {
      held: readonly TaskFile[];
      noteId?: string;
      onFileUpdated?: (updated: Upload) => void;
    },
  ): Promise<TaskFile[]> {
    return upload.uploadFiles(files, {
      quota: (limits) => limits.attachmentsPerNote,
      held,
      ownerId: noteId,
      onFileUpdated,
    });
  }

  /** Tells about uploads of a new note turned after their upload. */
  function announceTurnedFiles(
    turned: Upload[],
    onFileUpdated: (updated: Upload) => void,
  ) {
    upload.announceScans(turned, { onFileUpdated });
  }

  return {
    uploading: upload.uploading,
    uploadError: upload.uploadError,
    uploadFiles,
    announceTurnedFiles,
    removeAttachment: upload.removeAttachment,
  };
}

export type NoteFileUpload = ReturnType<typeof useNoteFileUpload>;
