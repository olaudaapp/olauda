import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { ReportCategory, ReportNoteDto } from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { useShareLink } from '@/common/composables/useShareLink';
import { useToast } from '@/common/composables/useToast';
import { haptic } from '@/common/utils/haptics';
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
  const { shareLink } = useShareLink();

  const reportTarget = ref<string | null>(null);
  const reportCategory = ref<ReportCategory | null>(null);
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
    mutationFn: (body: ReportNoteDto) =>
      unwrap(
        api.POST('/groups/{group_id}/notes/reports', {
          params: { path: { group_id: groupId } },
          body,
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
    reportCategory.value = null;
    reportReason.value = '';
  }

  function cancelReport() {
    reportTarget.value = null;
    reportCategory.value = null;
    reportReason.value = '';
  }

  async function sendReport() {
    const noteId = reportTarget.value;
    if (!noteId) return;
    const category = reportCategory.value;
    const reason = reportReason.value;
    cancelReport();

    try {
      await report.mutateAsync({ noteId, category, reason });
      haptic('success');
      toast(t('notes.success.report'));
    } catch (e) {
      toast.error(apiErrorMessage(e, t('notes.errors.report')));
    }
  }

  function shareNote(noteId: string) {
    return shareLink(absoluteUrl(noteRoute(groupId, noteId)));
  }

  return {
    deleteNote,
    shareNote,
    reportTarget,
    reportCategory,
    reportReason,
    startReport,
    cancelReport,
    sendReport,
  };
}
