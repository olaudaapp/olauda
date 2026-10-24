import { ref, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import { uploadTaskFile } from '@/api/files';
import { useToast } from '@/common/composables/useToast';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import type { TaskFile, TaskType } from '@/modules/tasks/types';
import {
  isAcceptedFile,
  isImageFile,
} from '@/modules/tasks/utils/acceptedFiles';
import {
  attachmentQuotaViolation,
  type AttachmentQuotaViolation,
  type HeldFiles,
} from '@/modules/tasks/utils/attachmentQuota';
import { shrinkImage } from '@/modules/tasks/utils/imageConversion';
import { taskKeys, uploadLimitsQuery } from '@/modules/tasks/utils/taskQueries';

const BYTES_PER_MB = 1024 * 1024;

/** Where a selection of files goes. */
export interface UploadTarget {
  type: TaskType;
  /** The files the task or form already holds, for the quota. */
  held: readonly TaskFile[];
  /** Missing for a task not created yet, whose form keeps the uploads. */
  taskId?: string;
}

/**
 * Uploads files for tasks of `groupId` and removes attachments again. Every
 * caller tracks its own progress and error.
 */
export function useTaskFileUpload(groupId: MaybeRefOrGetter<string>) {
  const { t } = useI18n();
  const toast = useToast();
  const userStore = useUserStore();
  const queryClient = useQueryClient();
  // Until the limits arrive, the server alone checks them.
  const { data: limits } = useQuery(uploadLimitsQuery());

  const uploading = ref(false);
  const uploadError = ref('');

  // Every view of a task shows its files, the list's cards included.
  const reloadTasks = () =>
    void queryClient.invalidateQueries({
      queryKey: taskKeys.all(toValue(groupId)),
    });

  // A file for an existing task is attached right away; for a new task it
  // waits in the form until the task is created.
  const fileUpload = useMutation({
    mutationFn: async ({
      file,
      taskId,
    }: {
      file: File;
      taskId?: string;
    }): Promise<TaskFile> => {
      const upload = await uploadTaskFile(toValue(groupId), file);
      if (!taskId) return upload;

      return unwrap(
        api.POST('/groups/{group_id}/items/{id}/attachments', {
          params: { path: { group_id: toValue(groupId), id: taskId } },
          body: { assetId: upload.id },
        }),
      );
    },
  });

  const attachmentRemoval = useMutation({
    mutationFn: ({
      taskId,
      attachmentId,
    }: {
      taskId: string;
      attachmentId: string;
    }) =>
      unwrap(
        api.DELETE(
          '/groups/{group_id}/items/{id}/attachments/{attachment_id}',
          {
            params: {
              path: {
                group_id: toValue(groupId),
                id: taskId,
                attachment_id: attachmentId,
              },
            },
          },
        ),
      ),
    onSuccess: reloadTasks,
  });

  function heldFiles({ held, taskId }: UploadTarget): HeldFiles {
    const total = held.length;
    // Every upload in a new task's form is the member's own.
    if (!taskId) return { own: total, total };

    const userId = userStore.user?.id;
    const own = held.filter(
      (file) => 'createdBy' in file && file.createdBy === userId,
    ).length;
    return { own, total };
  }

  function quotaMessage({ limit, max, remaining }: AttachmentQuotaViolation) {
    const scope = limit === 'perUploader' ? 'own' : 'task';
    return remaining === 0
      ? t(`tasks.errors.${scope}_quota_reached`, { max })
      : t(`tasks.errors.${scope}_quota_exceeded`, { max, remaining });
  }

  function fail(message: string) {
    uploadError.value = message;
    toast.error(message);
  }

  /** The files a selection may upload, or a reason it may not. */
  async function prepare(files: File[], target: UploadTarget) {
    const quota = limits.value?.attachmentsPerTask.find(
      (entry) => entry.itemType === target.type,
    );
    // A selection that does not fit is refused as a whole rather than cut
    // down, so the member decides which files to leave out.
    const violation =
      quota && attachmentQuotaViolation(quota, heldFiles(target), files.length);
    if (violation) return { refusal: quotaMessage(violation) };

    // Every file is prepared and measured before the first upload starts, so
    // one oversized file stops the whole selection like the quota does.
    const prepared = await Promise.all(
      files.map(async (original) => ({
        original,
        file: isImageFile(original)
          ? await shrinkImage(original, limits.value?.maxImageDimension)
          : original,
      })),
    );
    const maxBytes = limits.value?.maxFileBytes;
    const oversized =
      maxBytes && prepared.find(({ file }) => file.size > maxBytes);
    if (maxBytes && oversized) {
      return {
        refusal: t('tasks.errors.file_too_large', {
          name: oversized.original.name,
          max: maxBytes / BYTES_PER_MB,
        }),
      };
    }

    return { files: prepared.map(({ file }) => file) };
  }

  function failureMessage(
    failures: unknown[],
    uploaded: number,
    total: number,
  ) {
    if (uploaded > 0) {
      // The quota does not lift on the next attempt, so the member learns
      // to upload the rest later rather than right away.
      const overQuota = failures.some(
        (reason) => apiErrorCode(reason) === 'UPLOAD_QUOTA_EXCEEDED',
      );
      return t(
        overQuota
          ? 'tasks.errors.upload_files_partial_quota'
          : 'tasks.errors.upload_files_partial',
        { uploaded, total },
      );
    }
    // The picker filters by name and type; only the server sees whether
    // the content really is one of the accepted kinds.
    const unsupported = failures.some(
      (reason) => apiErrorCode(reason) === 'UNSUPPORTED_FILE',
    );
    return unsupported
      ? t('tasks.errors.file_unsupported')
      : apiErrorMessage(failures[0], t('tasks.errors.upload_files'));
  }

  /**
   * Uploads the accepted ones among `files` and resolves to those that went
   * through. Nothing is uploaded when the selection breaks a limit.
   */
  async function uploadFiles(
    files: File[],
    target: UploadTarget,
  ): Promise<TaskFile[]> {
    const accepted = files.filter(isAcceptedFile);
    if (accepted.length === 0) return [];

    uploading.value = true;
    uploadError.value = '';
    try {
      const selection = await prepare(accepted, target);
      if (!selection.files) {
        fail(selection.refusal);
        return [];
      }

      const progressToast = toast.progress(
        t('tasks.files.uploading'),
        selection.files.length,
      );
      const results = await Promise.allSettled(
        selection.files.map((file) =>
          fileUpload
            .mutateAsync({ file, taskId: target.taskId })
            .finally(() => progressToast.increment()),
        ),
      );

      const uploaded = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : [],
      );
      const failures = results.flatMap((result) =>
        result.status === 'rejected' ? [result.reason as unknown] : [],
      );
      // A selection of several files is reloaded once, after the last one.
      if (target.taskId && uploaded.length > 0) reloadTasks();

      if (failures.length === 0) {
        progressToast.dismiss();
      } else {
        uploadError.value = failureMessage(
          failures,
          uploaded.length,
          selection.files.length,
        );
        progressToast.settle(uploadError.value, {
          type: uploaded.length > 0 ? 'warning' : 'error',
        });
      }
      return uploaded;
    } finally {
      uploading.value = false;
    }
  }

  /** Resolves to whether the attachment is gone. */
  async function removeAttachment(taskId: string, attachmentId: string) {
    try {
      await attachmentRemoval.mutateAsync({ taskId, attachmentId });
      return true;
    } catch (e) {
      toast.error(apiErrorMessage(e, t('tasks.errors.delete_file')));
      return false;
    }
  }

  return {
    uploading,
    uploadError,
    uploadFiles,
    removeAttachment,
  };
}
