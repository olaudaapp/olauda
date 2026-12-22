import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { ReportCategory, ReportItemDto } from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { useShareLink } from '@/common/composables/useShareLink';
import { useToast } from '@/common/composables/useToast';
import { haptic } from '@/common/utils/haptics';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { Task } from '@/modules/tasks/types';
import { taskRoute } from '@/modules/tasks/utils/routes';
import { removeCachedTask, taskKeys } from '@/modules/tasks/utils/taskQueries';

/** Deleting, reporting and sharing a task. */
export function useTaskActions(groupId: string) {
  const { t } = useI18n();
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();
  const { absoluteUrl } = useAbsoluteUrl();
  const { shareLink } = useShareLink();

  const showReportConfirm = ref(false);
  const reportCategory = ref<ReportCategory | null>(null);
  const reportReason = ref('');
  const reportTarget = ref<Task | null>(null);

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
      toast.error(apiErrorMessage(e, t('tasks.errors.delete')));
      return false;
    }
  }

  function reportItem(task: Task) {
    reportTarget.value = task;
    reportCategory.value = null;
    reportReason.value = '';
    showReportConfirm.value = true;
  }

  function cancelReport() {
    showReportConfirm.value = false;
    reportTarget.value = null;
    reportCategory.value = null;
    reportReason.value = '';
  }

  async function doReport() {
    const task = reportTarget.value;
    if (!task) return;
    const category = reportCategory.value;
    const reason = reportReason.value;
    cancelReport();

    try {
      await report.mutateAsync({ itemId: task.id, category, reason });
      haptic('success');
      toast(t('tasks.success.report'));
    } catch (e) {
      toast.error(apiErrorMessage(e, t('tasks.errors.report')));
    }
  }

  function shareItem(task: Task) {
    return shareLink(absoluteUrl(taskRoute(groupId, task.id)));
  }

  return {
    showReportConfirm,
    reportCategory,
    reportReason,
    reportItem,
    doReport,
    cancelReport,
    deleteItem,
    shareItem,
  };
}
