import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import type { NoteDraftDto } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import { chooseFiles } from '@/modules/tasks/utils/acceptedFiles';
import type { TaskFile } from '@/modules/tasks/types';
import type { NotePrefill } from '@/modules/notes/types';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useNoteFileUpload } from './useNoteFileUpload';

/** The form's fields as read from the files, which come along. */
function draftPrefill(draft: NoteDraftDto, files: TaskFile[]): NotePrefill {
  return {
    title: draft.title,
    subjectId: draft.subjectId ?? undefined,
    topic: draft.topic ?? undefined,
    content: draft.content,
    guessLesson: true,
    files,
  };
}

/**
 * Uploads the files the member picks for a note, has them read, and opens a
 * new note's form filled in from them for the member to check. When reading
 * them doesn't work out, the form still opens with the files.
 */
export function useNoteDraft(groupId: MaybeRefOrGetter<string>) {
  const { t } = useI18n();
  const toast = useToast();
  const noteFormModal = useNoteFormModal();
  const { uploading, uploadFiles } = useNoteFileUpload(groupId);

  const draftNote = useMutation({
    mutationFn: ({
      groupId,
      attachmentIds,
    }: {
      groupId: string;
      attachmentIds: string[];
    }) =>
      unwrap(
        api.POST('/groups/{group_id}/notes/draft', {
          params: { path: { group_id: groupId } },
          body: { attachmentIds },
        }),
      ),
  });

  const busy = computed(() => uploading.value || draftNote.isPending.value);

  async function draftFromFiles(targetGroupId: string, files: TaskFile[]) {
    const progressToast = toast.progress(t('notes.draft.reading'), 1);
    try {
      const draft = await draftNote.mutateAsync({
        groupId: targetGroupId,
        attachmentIds: files.map((file) => file.id),
      });
      progressToast.dismiss();
      return draftPrefill(draft, files);
    } catch (e) {
      progressToast.settle(apiErrorMessage(e, t('notes.errors.read_files')), {
        type: 'error',
      });
      return { guessLesson: true, files };
    }
  }

  async function uploadNotes() {
    if (busy.value) return;
    const picked = await chooseFiles();
    if (picked.length === 0) return;

    // Fixed now, so navigating away while the files upload cannot retarget it.
    const targetGroupId = toValue(groupId);
    // Upload problems are told by the upload itself.
    const files = await uploadFiles(picked, { held: [] });
    if (files.length === 0) return;

    const prefill = await draftFromFiles(targetGroupId, files);
    noteFormModal.openNew(targetGroupId, { local: true, prefill });
  }

  return { busy, uploadNotes };
}
