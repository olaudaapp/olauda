import { ref, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery } from '@tanstack/vue-query';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import { toastError } from '@/api/toastError';
import {
  revertUploadRotation,
  uploadTaskFile,
  uploadFilesForDraft,
  type Attachment,
  type Upload,
  type UploadLimits,
} from '@/api/files';
import type {
  AttachmentQuota,
  FileDraftDto,
  FileDraftKind,
} from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { TaskFile } from '@/modules/tasks/types';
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
import { uploadLimitsQuery } from '@/modules/tasks/utils/taskQueries';

const BYTES_PER_MB = 1024 * 1024;
/** Longer window so the user has time to select Revert on the rotation toast. */
const REVERT_TOAST_DURATION_MS = 8000;

/** The messages for a full quota, by whose share is full. */
interface QuotaMessageKeys {
  reached: string;
  exceeded: string;
}

/** What holds files, such as a task or a note, and how its files change. */
export interface AttachmentOwner {
  attach: (
    groupId: string,
    ownerId: string,
    assetId: string,
  ) => Promise<Attachment>;
  detach: (
    groupId: string,
    ownerId: string,
    attachmentId: string,
  ) => Promise<unknown>;
  /** Reloads every view that shows the owner's files. */
  invalidate: (groupId: string) => unknown;
  quotaMessages: { own: QuotaMessageKeys; total: QuotaMessageKeys };
}

/** Where a selection of files goes. */
export interface AttachmentTarget {
  draft?: {
    kind: FileDraftKind;
    today: string;
    apply: (draft: FileDraftDto) => void;
  };
  /** The files the owner or form already holds, for the quota. */
  held: readonly TaskFile[];
  /** Missing for an owner not created yet, whose form keeps the uploads. */
  ownerId?: string;
  /** Called when an unattached draft upload is updated (for example, rotation reverted). */
  onFileUpdated?: (updated: Upload) => void;
}

interface AttachmentUploadTarget extends AttachmentTarget {
  quota: (limits: UploadLimits) => AttachmentQuota | undefined;
}

/** Where the result of reverting an automatic rotation goes. */
type RevertTarget = Pick<AttachmentTarget, 'ownerId' | 'onFileUpdated'>;

/**
 * Uploads files for what `owner` describes in `groupId` and removes its
 * attachments again. Every caller tracks its own progress and error.
 */
export function useAttachmentUpload(
  groupId: MaybeRefOrGetter<string>,
  owner: AttachmentOwner,
) {
  const { t } = useI18n();
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const userStore = useUserStore();
  const { usesAiProcessing } = useGroups();
  // Until the limits arrive, the server alone checks them.
  const { data: limits } = useQuery(uploadLimitsQuery());

  const uploading = ref(false);
  const uploadError = ref('');
  /** The attachment being deleted, once that was confirmed. */
  const removingId = ref<string | null>(null);

  const invalidate = () => void owner.invalidate(toValue(groupId));

  // A file for an existing owner is attached right away; for a new one it
  // waits in the form until the owner is created.
  const fileUpload = useMutation({
    mutationFn: async ({
      file,
      ownerId,
    }: {
      file: File;
      ownerId?: string;
    }): Promise<{ file: TaskFile; upload: Upload }> => {
      const upload = await uploadTaskFile(toValue(groupId), file);
      if (!ownerId) return { file: upload, upload };
      const attached = await owner.attach(toValue(groupId), ownerId, upload.id);
      return { file: attached, upload };
    },
  });

  const draftUpload = useMutation({
    mutationFn: ({
      id,
      files,
      kind,
      today,
    }: {
      id: string;
      files: File[];
      kind: FileDraftKind;
      today: string;
    }) => uploadFilesForDraft(id, files, today, kind),
  });

  async function revertRotation(
    targetGroupId: string,
    uploadId: string,
    target: RevertTarget,
  ) {
    try {
      const reverted = await revertUploadRotation(targetGroupId, uploadId);
      if (target.ownerId) {
        await owner.invalidate(targetGroupId);
      } else {
        target.onFileUpdated?.(reverted);
      }
    } catch (e) {
      toastError(e, t('tasks.errors.revert_rotation'));
    }
  }

  function notifyScanFeedback(
    targetGroupId: string,
    uploads: Upload[],
    target: RevertTarget,
  ) {
    for (const upload of uploads) {
      if (upload.scan?.rotatedBy) {
        toast(t('tasks.notices.image_rotated'), {
          duration: REVERT_TOAST_DURATION_MS,
          action: {
            labelKey: 'tasks.actions.revert_rotation',
            run: () => void revertRotation(targetGroupId, upload.id, target),
          },
        });
      }
    }

    if (uploads.some((upload) => upload.scan?.lowLegibility)) {
      toast(t('tasks.notices.low_legibility'));
    }

    if (uploads.some((upload) => upload.scan?.offTopic)) {
      toast(t('tasks.notices.off_topic'));
    }
  }

  const attachmentRemoval = useMutation({
    mutationFn: ({
      ownerId,
      attachmentId,
    }: {
      ownerId: string;
      attachmentId: string;
    }) => owner.detach(toValue(groupId), ownerId, attachmentId),
    onSuccess: invalidate,
  });

  function heldFiles({ held, ownerId }: AttachmentTarget): HeldFiles {
    const total = held.length;
    // Every upload in a new owner's form is the member's own.
    if (!ownerId) return { own: total, total };

    const userId = userStore.user?.id;
    const own = held.filter(
      (file) => 'createdBy' in file && file.createdBy === userId,
    ).length;
    return { own, total };
  }

  function quotaMessage({ limit, max, remaining }: AttachmentQuotaViolation) {
    const keys =
      limit === 'perUploader'
        ? owner.quotaMessages.own
        : owner.quotaMessages.total;
    return remaining === 0
      ? t(keys.reached, { max })
      : t(keys.exceeded, { max, remaining });
  }

  function fail(message: string) {
    uploadError.value = message;
    toast.error(message);
  }

  /** The files a selection may upload, or a reason it may not. */
  async function prepare(files: File[], target: AttachmentUploadTarget) {
    if (!userStore.isSuperadmin) {
      const quota = limits.value && target.quota(limits.value);
      // A selection that does not fit is refused as a whole rather than cut
      // down, so the member decides which files to leave out.
      const violation =
        quota &&
        attachmentQuotaViolation(quota, heldFiles(target), files.length);
      if (violation) return { refusal: quotaMessage(violation) };
    }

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
    target: AttachmentUploadTarget,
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

      const draft = target.draft;
      const id = toValue(groupId);
      // Without AI processing the files are only stored, and the member fills
      // in the form.
      if (
        draft &&
        !target.ownerId &&
        selection.files.length <= 12 &&
        usesAiProcessing(id)
      ) {
        const progress = toast.progress(t('groups.upload.reading'), 1);
        try {
          const result = await draftUpload.mutateAsync({
            id,
            files: selection.files,
            kind: draft.kind,
            today: draft.today,
          });
          if (result.draft) {
            progress.dismiss();
            draft.apply(result.draft);
          } else {
            progress.settle(t('groups.errors.read_files'), { type: 'error' });
          }
          notifyScanFeedback(id, result.files, target);
          return result.files;
        } catch (error) {
          const code = apiErrorCode(error);
          // Only a refusal before storage can safely fall back to ordinary uploads.
          const fallback =
            code === 'RATE_LIMITED' || code === 'GEMINI_NOT_CONFIGURED';
          const message = apiErrorMessage(
            error,
            t(
              fallback
                ? 'groups.errors.read_files'
                : 'tasks.errors.upload_files',
            ),
          );
          progress.settle(message, { type: 'error' });
          if (!fallback) {
            uploadError.value = message;
            return [];
          }
        }
      }

      const progressToast = toast.progress(
        t('tasks.files.uploading'),
        selection.files.length,
      );
      const results = await Promise.allSettled(
        selection.files.map((file) =>
          fileUpload
            .mutateAsync({ file, ownerId: target.ownerId })
            .finally(() => progressToast.increment()),
        ),
      );

      const targetGroupId = toValue(groupId);
      const uploadedEntries = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : [],
      );
      const uploaded = uploadedEntries.map((entry) => entry.file);
      const failures = results.flatMap((result) =>
        result.status === 'rejected' ? [result.reason as unknown] : [],
      );
      // A selection of several files is reloaded once, after the last one.
      if (target.ownerId && uploaded.length > 0) invalidate();

      if (failures.length === 0) {
        progressToast.dismiss();
      } else {
        uploadError.value = failureMessage(
          failures,
          uploaded.length,
          selection.files.length,
        );
        progressToast.settle(uploadError.value, {
          type: 'error',
        });
      }

      if (uploadedEntries.length > 0) {
        notifyScanFeedback(
          targetGroupId,
          uploadedEntries.map((entry) => entry.upload),
          target,
        );
      }

      return uploaded;
    } finally {
      uploading.value = false;
    }
  }

  /**
   * Asks first, wherever the file is deleted from: it is gone at once and for
   * everyone, even if the form around it is cancelled. Resolves to whether
   * the attachment is gone.
   */
  async function removeAttachment(ownerId: string, attachmentId: string) {
    if (removingId.value) return false;
    const isConfirmed = await confirmModal.ask({
      title: t('tasks.confirm_delete_file.title'),
      content: t('tasks.confirm_delete_file.description'),
      submitText: t('common.actions.delete'),
      danger: true,
    });
    if (!isConfirmed) return false;

    removingId.value = attachmentId;
    try {
      await attachmentRemoval.mutateAsync({ ownerId, attachmentId });
      return true;
    } catch (e) {
      toastError(e, t('tasks.errors.delete_file'));
      return false;
    } finally {
      removingId.value = null;
    }
  }

  return {
    uploading,
    uploadError,
    uploadFiles,
    removingId,
    removeAttachment,
  };
}

export type AttachmentUpload = ReturnType<typeof useAttachmentUpload>;
