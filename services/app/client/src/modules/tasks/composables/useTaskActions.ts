import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { ReportItemDto } from '@/api/schema';
import { toastError } from '@/api/toastError';
import { useSharing } from '@/modules/shares/composables/useSharing';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { Task } from '@/modules/tasks/types';
import { removeCachedTask, taskKeys } from '@/modules/tasks/utils/taskQueries';
import { useReportDialog, type Report } from './useReportDialog';

/** Deleting, reporting and sharing a task. */
export function useTaskActions(groupId: string) {
  const { t } = useI18n();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();
  const { canStopSharing, share, stopSharing } = useSharing(groupId);

  const deletion = useMutation({
    mutationFn: (taskId: string) =>
      unwrap(
        api.DELETE('/groups/{group_id}/items/{id}', {
          params: { path: { group_id: groupId, id: taskId } },
        }),
      ),
    onSuccess: (_, taskId) => {
      removeCachedTask(queryClient, groupId, taskId);
      void queryClient.invalidateQueries({
        queryKey: taskKeys.lists(groupId),
      });
    },
  });

  const report = useMutation({
    mutationFn: (body: ReportItemDto) =>
      unwrap(
        api.POST('/groups/{group_id}/items/reports', {
          params: { path: { group_id: groupId } },
          body,
        }),
      ),
  });
  const reportDialog = useReportDialog<string>({
    send: (itemId, details) => report.mutateAsync({ itemId, ...details }),
    messages: { success: 'tasks.success.report', error: 'tasks.errors.report' },
  });
  const reportAttachment = (
    itemId: string,
    attachmentId: string,
    details: Report,
  ) => report.mutateAsync({ itemId, attachmentId, ...details });

  /** Resolves to whether the task is gone, so a view of it knows to close. */
  async function deleteItem(taskId: string): Promise<boolean> {
    const isConfirmed = await confirmModal.ask({
      title: t('tasks.confirm_delete.title'),
      content: t('tasks.confirm_delete.description'),
      submitText: t('common.actions.delete'),
      danger: true,
    });
    if (!isConfirmed) return false;

    try {
      await deletion.mutateAsync(taskId);
      return true;
    } catch (e) {
      toastError(e, t('tasks.errors.delete'));
      return false;
    }
  }

  const shareItem = ({ id }: Task) => share({ kind: 'task', id });
  const stopSharingItem = ({ id }: Task) => stopSharing({ kind: 'task', id });

  return {
    reportDialog,
    reportAttachment,
    deleteItem,
    canStopSharing,
    shareItem,
    stopSharingItem,
  };
}
