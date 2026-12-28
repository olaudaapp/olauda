import type { MaybeRefOrGetter } from 'vue';
import api, { unwrap } from '@/api/client';
import type { Upload } from '@/api/files';
import { queryClient } from '@/api/queryClient';
import type { TaskCategory, TaskFile } from '@/modules/tasks/types';
import { taskKeys } from '@/modules/tasks/utils/taskQueries';
import {
  useAttachmentUpload,
  type AttachmentOwner,
  type AttachmentUploadTarget,
} from './useAttachmentUpload';

/** Where a selection of files goes. */
export interface UploadTarget {
  category: TaskCategory;
  /** The files the task or form already holds, for the quota. */
  held: readonly TaskFile[];
  /** Missing for a task not created yet, whose form keeps the uploads. */
  taskId?: string;
  draft?: AttachmentUploadTarget['draft'];
  onFileUpdated?: (updated: Upload) => void;
}

export const TASK_ATTACHMENTS: AttachmentOwner = {
  attach: (groupId, taskId, assetId) =>
    unwrap(
      api.POST('/groups/{group_id}/items/{id}/attachments', {
        params: { path: { group_id: groupId, id: taskId } },
        body: { assetId },
      }),
    ),
  detach: (groupId, taskId, attachmentId) =>
    unwrap(
      api.DELETE('/groups/{group_id}/items/{id}/attachments/{attachment_id}', {
        params: {
          path: { group_id: groupId, id: taskId, attachment_id: attachmentId },
        },
      }),
    ),
  // Every view of a task shows its files, the list's cards included.
  invalidate: (groupId) =>
    queryClient.invalidateQueries({ queryKey: taskKeys.all(groupId) }),
  quotaMessages: {
    own: {
      reached: 'tasks.errors.own_quota_reached',
      exceeded: 'tasks.errors.own_quota_exceeded',
    },
    total: {
      reached: 'tasks.errors.task_quota_reached',
      exceeded: 'tasks.errors.task_quota_exceeded',
    },
  },
};

/**
 * Uploads files for tasks of `groupId` and removes attachments again. Every
 * caller tracks its own progress and error.
 */
export function useTaskFileUpload(groupId: MaybeRefOrGetter<string>) {
  const upload = useAttachmentUpload(groupId, TASK_ATTACHMENTS);

  /**
   * Uploads the accepted ones among `files` and resolves to those that went
   * through. Nothing is uploaded when the selection breaks a limit.
   */
  function uploadFiles(
    files: File[],
    { category, held, taskId, draft, onFileUpdated }: UploadTarget,
  ): Promise<TaskFile[]> {
    return upload.uploadFiles(files, {
      quota: (limits) =>
        limits.attachmentsPerTask.find((entry) => entry.category === category),
      held,
      ownerId: taskId,
      draft,
      onFileUpdated,
    });
  }

  return {
    uploading: upload.uploading,
    uploadError: upload.uploadError,
    uploadFiles,
    removingId: upload.removingId,
    removeAttachment: upload.removeAttachment,
  };
}
