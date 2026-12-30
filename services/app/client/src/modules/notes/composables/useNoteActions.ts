import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { ReportNoteDto } from '@/api/schema';
import { toastError } from '@/api/toastError';
import { useSharing } from '@/modules/shares/composables/useSharing';
import {
  useReportDialog,
  type Report,
} from '@/modules/tasks/composables/useReportDialog';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { noteKeys, removeCachedNote } from '@/modules/notes/utils/noteQueries';

/** Deleting, reporting and sharing a note. */
export function useNoteActions(groupId: string) {
  const { t } = useI18n();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();
  const { canStopSharing, share, stopSharing } = useSharing(groupId);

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
  const reportDialog = useReportDialog<string>({
    send: (noteId, details) => report.mutateAsync({ noteId, ...details }),
    messages: { success: 'notes.success.report', error: 'notes.errors.report' },
  });
  const reportAttachment = (
    noteId: string,
    attachmentId: string,
    details: Report,
  ) => report.mutateAsync({ noteId, attachmentId, ...details });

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
      toastError(e, t('notes.errors.delete'));
      return false;
    }
  }

  const shareNote = (id: string) => share({ kind: 'note', id });
  const stopSharingNote = (id: string) => stopSharing({ kind: 'note', id });

  return {
    deleteNote,
    canStopSharing,
    shareNote,
    stopSharingNote,
    reportDialog,
    reportAttachment,
  };
}
