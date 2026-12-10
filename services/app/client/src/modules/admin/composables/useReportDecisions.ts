import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { adminKeys } from '@/modules/admin/utils/adminQueries';
import type { AdminReport, ReportAction } from '@/modules/admin/types';

interface Decision {
  report: AdminReport;
  action: ReportAction;
}

const ERROR_KEYS: Record<ReportAction, string> = {
  dismiss: 'admin.reports.errors.dismiss',
  deleteContent: 'admin.reports.errors.delete_content',
  banAuthor: 'admin.reports.errors.ban_author',
};

/**
 * What a superadmin decides about a report. A decision covers every open
 * report about the same content; the lists reload through the reports' live
 * updates. Reports being decided are left out of `pending` at once, so a
 * queue can move on before the server answers.
 */
export function useReportDecisions() {
  const { t } = useI18n();
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();
  const deciding = ref(new Set<string>());

  const decision = useMutation({
    mutationFn: ({ report, action }: Decision) =>
      unwrap(
        api.POST('/admin/reports/{id}/decision', {
          params: { path: { id: report.id } },
          body: { action },
        }),
      ),
    onMutate: ({ report }) => {
      deciding.value = new Set(deciding.value).add(report.id);
    },
    onSuccess: (_, { action }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.reports() }),
        queryClient.invalidateQueries({ queryKey: adminKeys.statsSummary() }),
        action === 'banAuthor' &&
          queryClient.invalidateQueries({ queryKey: adminKeys.users() }),
      ]),
    onError: (error, { action }) =>
      toast.error(apiErrorMessage(error, t(ERROR_KEYS[action]))),
    onSettled: (_, __, { report }) => {
      const next = new Set(deciding.value);
      next.delete(report.id);
      deciding.value = next;
    },
  });

  function dismiss(report: AdminReport) {
    decision.mutate({ report, action: 'dismiss' });
  }

  /** Asks first unless `confirmed`, as in a queue built for quick decisions. */
  async function deleteContent(report: AdminReport, confirmed = false) {
    const ok =
      confirmed ||
      (await confirmModal.ask({
        title: t('admin.reports.confirm_delete_content.title'),
        content: t('admin.reports.confirm_delete_content.description'),
        submitText: t('common.actions.delete'),
        danger: true,
      }));
    if (ok) decision.mutate({ report, action: 'deleteContent' });
  }

  async function banAuthor(report: AdminReport) {
    const ok = await confirmModal.ask({
      title: t('admin.reports.confirm_ban_author.title'),
      content: t('admin.reports.confirm_ban_author.description', {
        email: report.creatorEmail ?? '',
      }),
      submitText: t('admin.reports.actions.ban_author'),
      danger: true,
    });
    if (ok) decision.mutate({ report, action: 'banAuthor' });
  }

  return {
    dismiss,
    deleteContent,
    banAuthor,
    isDeciding: (report: AdminReport) => deciding.value.has(report.id),
    busy: computed(() => decision.isPending.value),
  };
}
