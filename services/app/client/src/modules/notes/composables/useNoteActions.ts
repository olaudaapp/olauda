import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { useToast } from '@/common/composables/useToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { noteRoute } from '@/modules/notes/utils/routes';
import { noteKeys, removeCachedNote } from '@/modules/notes/utils/noteQueries';

/** Deleting, reporting and sharing a note. */
export function useNoteActions(groupId: string) {
  const { t } = useI18n();
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();
  const { absoluteUrl } = useAbsoluteUrl();

  const reportTarget = ref<string | null>(null);
  const reportReason = ref('');

  const deletion = useMutation({
    mutationFn: (noteId: string) =>
      unwrap(
        api.DELETE('/groups/{group_id}/notes/{id}', {
          params: { path: { group_id: groupId, id: noteId } },
        }),
      ),
    onSuccess: (_, noteId) => {
      removeCachedNote(queryClient, groupId, noteId);
      void queryClient.invalidateQueries({
        queryKey: noteKeys.lists(groupId),
      });
    },
  });

  const report = useMutation({
    mutationFn: ({ noteId, reason }: { noteId: string; reason: string }) =>
      unwrap(
        api.POST('/groups/{group_id}/notes/reports', {
          params: { path: { group_id: groupId } },
          body: { noteId, reason },
        }),
      ),
  });

  /** Resolves to whether the note is gone, so a view of it knows to close. */
  async function deleteNote(noteId: string): Promise<boolean> {
    const isConfirmed = await confirmModal.ask({
      title: t('notes.confirm_delete.title'),
      content: t('notes.confirm_delete.description'),
      submitText: t('common.actions.delete'),
      danger: true,
    });
    if (!isConfirmed) return false;

    try {
      await deletion.mutateAsync(noteId);
      return true;
    } catch (e) {
      toast.error(apiErrorMessage(e, t('notes.errors.delete')));
      return false;
    }
  }

  function startReport(noteId: string) {
    reportTarget.value = noteId;
    reportReason.value = '';
  }

  function cancelReport() {
    reportTarget.value = null;
    reportReason.value = '';
  }

  async function sendReport() {
    const noteId = reportTarget.value;
    if (!noteId) return;
    const reason = reportReason.value;
    cancelReport();

    try {
      await report.mutateAsync({ noteId, reason });
      toast(t('notes.success.report'));
    } catch (e) {
      toast.error(apiErrorMessage(e, t('notes.errors.report')));
    }
  }

  async function shareNote(noteId: string) {
    const shareUrl = absoluteUrl(noteRoute(groupId, noteId));

    if (navigator.share) {
      try {
        await navigator.share({ url: shareUrl });
      } catch {
        // Closing the share sheet is the member's choice, not a failure.
      }
      return;
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      toast(t('common.success.copy_link'));
    } catch {
      toast.error(t('common.errors.copy_link'));
    }
  }

  return {
    deleteNote,
    shareNote,
    reportTarget,
    reportReason,
    startReport,
    cancelReport,
    sendReport,
  };
}
