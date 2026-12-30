import { ref } from 'vue';
import { refAutoReset } from '@vueuse/core';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { toastError } from '@/api/toastError';
import type { ReportAction } from '@/modules/admin/types';
import {
  adminKeys,
  refreshAfterAction,
} from '@/modules/admin/utils/adminQueries';
import {
  REPORT_TYPE_LABELS,
  type ReportCase,
} from '@/modules/admin/utils/reportCases';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

const ERRORS: Record<ReportAction, string> = {
  dismiss: 'Couldn’t dismiss the report.',
  deleteContent: 'Couldn’t delete the content.',
  banAuthor: 'Couldn’t ban the author.',
};

/** Longer than the pause within a double tap. */
const SETTLE_MS = 700;

/** What was reported, within a sentence. */
const nameOf = ({ content }: ReportCase) =>
  REPORT_TYPE_LABELS[content.reportType].toLowerCase();

/**
 * What a superadmin decides about a case. A decision covers every open report
 * about the same content; the lists reload through the reports' live updates.
 */
export function useReportDecisions() {
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();
  const deciding = ref(new Set<string>());
  const isSettling = refAutoReset(false, SETTLE_MS);

  const decision = useMutation({
    mutationFn: ({
      target,
      action,
    }: {
      target: ReportCase;
      action: ReportAction;
    }) =>
      unwrap(
        api.POST('/admin/reports/{id}/decision', {
          params: { path: { id: target.content.id } },
          body: { action },
        }),
      ),
    onMutate: ({ target }) => {
      isSettling.value = true;
      deciding.value = new Set(deciding.value).add(target.key);
    },
    onSuccess: (_, { action }) =>
      refreshAfterAction(
        queryClient,
        adminKeys.reports(),
        adminKeys.statsSummary(),
        ...(action === 'banAuthor' ? [adminKeys.users()] : []),
      ),
    onError: (error, { action }) => toastError(error, ERRORS[action]),
    onSettled: (_, __, { target }) => {
      const next = new Set(deciding.value);
      next.delete(target.key);
      deciding.value = next;
    },
  });

  /** Lets the content stay. */
  function dismiss(target: ReportCase) {
    decision.mutate({ target, action: 'dismiss' });
  }

  /** Upholds the case; content that is gone already has nothing to ask about. */
  async function deleteContent(target: ReportCase) {
    const { contentDeleted, reportType } = target.content;
    const confirmed =
      contentDeleted ||
      (await confirmModal.ask({
        title: `Delete ${REPORT_TYPE_LABELS[reportType]}?`,
        content: `The ${nameOf(target)} is permanently deleted from its group.`,
        submitText: 'Delete',
        danger: true,
      }));
    if (confirmed) decision.mutate({ target, action: 'deleteContent' });
  }

  async function banAuthor(target: ReportCase) {
    const { contentDeleted, creatorEmail } = target.content;
    const deletion = contentDeleted
      ? ''
      : ` The ${nameOf(target)} is permanently deleted.`;
    const confirmed = await confirmModal.ask({
      title: 'Ban Author?',
      content: `${creatorEmail ?? 'The author'} is signed out on all devices and can’t sign in anymore.${deletion}`,
      submitText: 'Ban Author',
      danger: true,
    });
    if (confirmed) decision.mutate({ target, action: 'banAuthor' });
  }

  return {
    dismiss,
    deleteContent,
    banAuthor,
    isDeciding: (target: ReportCase) => deciding.value.has(target.key),
    /**
     * Just after a decision, when its case has left and the next one has moved
     * up under the finger that decided it.
     */
    isSettling,
  };
}
