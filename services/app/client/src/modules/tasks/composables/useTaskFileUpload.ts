import type { MaybeRefOrGetter } from 'vue';
import api, { unwrap } from '@/api/client';
import { queryClient } from '@/api/queryClient';
import type { TaskCategory } from '@/modules/tasks/types';
import { taskKeys } from '@/modules/tasks/utils/taskQueries';
import {
  useAttachmentUpload,
  type AttachmentOwner,
  type AttachmentTarget,
} from './useAttachmentUpload';

const TASK_ATTACHMENTS: AttachmentOwner = {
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

  return {
    ...upload,
    /** How many files a task takes depends on its category. */
    uploadFiles: (
      files: File[],
      { category, ...target }: AttachmentTarget & { category: TaskCategory },
    ) =>
      upload.uploadFiles(files, {
        ...target,
        quota: (limits) =>
          limits.attachmentsPerTask.find(
            (entry) => entry.category === category,
          ),
      }),
  };
}
