import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import { useGroupUploadModal } from '@/modules/groups/stores/useGroupUploadModal';
import { draftChoices } from '@/modules/groups/utils/fileDraft';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { isAcceptedFile } from '@/modules/tasks/utils/acceptedFiles';
import { useGroups } from './useGroups';

// A native share has files but no destination. Keep the selection on the
// device until the member has chosen where it belongs.
export function useGroupFileUpload() {
  const { t } = useI18n();
  const toast = useToast();
  const { findGroup, userGroups } = useGroups();
  const review = useGroupUploadModal();
  const note = useNoteFormModal();

  return async function uploadFiles(
    groupId: string,
    pick: () => Promise<File[]>,
  ) {
    try {
      const picked = await pick();
      if (!picked.length) return;
      const files = picked.filter(isAcceptedFile);
      if (!files.length) return toast.error(t('tasks.errors.file_unsupported'));
      if (files.length > 12)
        return toast.error(t('groups.errors.too_many_files', { max: 12 }));
      const choices = draftChoices(
        findGroup(groupId)?.effectivePermissions ?? [],
      );
      if (!choices.length) return;
      if (choices.length === 1 && userGroups.value.length === 1) {
        note.openNew(groupId, { prefill: { sharedFiles: files } });
      } else {
        review.open({ groupId, files });
      }
    } catch {
      toast.error(t('groups.errors.read_picture'));
    }
  };
}
