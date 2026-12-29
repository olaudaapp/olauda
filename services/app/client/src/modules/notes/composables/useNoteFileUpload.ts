import type { MaybeRefOrGetter } from 'vue';
import api, { unwrap } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import {
  useAttachmentUpload,
  type AttachmentOwner,
  type AttachmentTarget,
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

  return {
    ...upload,
    uploadFiles: (files: File[], target: AttachmentTarget) =>
      upload.uploadFiles(files, {
        ...target,
        quota: (limits) => limits.attachmentsPerNote,
      }),
  };
}
