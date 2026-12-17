import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import type { Upload } from '@/api/files';
import type { NoteDraftDto } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import { chooseFiles } from '@/modules/tasks/utils/acceptedFiles';
import type { TaskFile } from '@/modules/tasks/types';
import type { NotePrefill } from '@/modules/notes/types';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useNoteFileUpload } from './useNoteFileUpload';

export interface NoteDraftOptions {
  /** Confirms creation with a toast when the new note isn't shown on screen. */
  confirm?: boolean;
  /** Context prefill from the current page, used when the draft leaves fields open. */
  prefill?: NotePrefill;
  /** How the files are picked; the page's own picker by default. */
  pick?: () => Promise<File[]>;
}

/** How the note is filed as read from the files, which come along. */
function draftPrefill(
  draft: NoteDraftDto,
  files: TaskFile[],
  fallback: NotePrefill = {},
): NotePrefill {
  const sameSubject =
    !draft.subjectId || draft.subjectId === fallback.subjectId;
  return {
    title: draft.title,
    subjectId: draft.subjectId ?? fallback.subjectId,
    courseId: sameSubject ? fallback.courseId : undefined,
    topic: draft.topic ?? (sameSubject ? fallback.topic : undefined),
    lesson: sameSubject ? fallback.lesson : undefined,
    guessLesson: !(sameSubject && fallback.lesson),
    files,
  };
}

const withReplaced = (files: TaskFile[], updated: Upload) =>
  files.map((file) => (file.id === updated.id ? updated : file));

/**
 * Uploads the files the member picks for a note, has them read and its
 * pictures turned upright, and opens a new note's form filled in from them
 * for the member to check. When reading them doesn't work out, the form still
 * opens with the files.
 */
export function useNoteDraft(groupId: MaybeRefOrGetter<string>) {
  const { t } = useI18n();
  const toast = useToast();
  const noteFormModal = useNoteFormModal();
  const { uploading, uploadFiles, announceTurnedFiles } =
    useNoteFileUpload(groupId);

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

  async function uploadNotes(options: NoteDraftOptions = {}) {
    if (busy.value) return;
    const picked = await (options.pick ?? chooseFiles)();
    if (picked.length === 0) return;

    // Fixed now, so navigating away while the files upload cannot retarget it.
    const targetGroupId = toValue(groupId);
    const fallback = options.prefill ?? {};

    // A turn reverted from its notice reaches the files here until the form
    // opens, and the form after that.
    let files: TaskFile[] = [];
    const onFileUpdated = (updated: Upload) => {
      files = withReplaced(files, updated);
      noteFormModal.replaceFile(updated);
    };

    // Upload problems are told by the upload itself.
    files = await uploadFiles(picked, { held: [], onFileUpdated });
    if (files.length === 0) return;

    const progressToast = toast.progress(t('notes.draft.reading'), 1);
    let prefill: NotePrefill;
    try {
      const draft = await draftNote.mutateAsync({
        groupId: targetGroupId,
        attachmentIds: files.map((file) => file.id),
      });
      progressToast.dismiss();
      files = draft.turnedFiles.reduce(withReplaced, files);
      announceTurnedFiles(draft.turnedFiles, onFileUpdated);
      prefill = draftPrefill(draft, files, fallback);
    } catch (e) {
      progressToast.settle(apiErrorMessage(e, t('notes.errors.read_files')), {
        type: 'error',
      });
      prefill = { ...fallback, guessLesson: !fallback.lesson, files };
    }

    noteFormModal.openNew(targetGroupId, {
      local: true,
      confirm: options.confirm,
      prefill,
    });
  }

  return { busy, uploadNotes };
}
