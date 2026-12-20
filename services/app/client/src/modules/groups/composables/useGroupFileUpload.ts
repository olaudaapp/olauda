import { computed, ref, shallowRef, toValue, type MaybeRefOrGetter } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import type { Upload } from '@/api/files';
import type { FileDraftDto, FileDraftKind } from '@/api/schema';
import { useToast } from '@/common/composables/useToast';
import { useGroupUploadModal } from '@/modules/groups/stores/useGroupUploadModal';
import {
  draftChoices,
  noteDraftPrefill,
  taskDraftPrefill,
} from '@/modules/groups/utils/fileDraft';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useAttachmentUpload } from '@/modules/tasks/composables/useAttachmentUpload';
import { TASK_ATTACHMENTS } from '@/modules/tasks/composables/useTaskFileUpload';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import type { TaskFile } from '@/modules/tasks/types';
import {
  chooseFiles,
  isAcceptedFile,
} from '@/modules/tasks/utils/acceptedFiles';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import type {
  NoteCreateDefaults,
  TaskCreateDefaults,
} from './useGroupCreateContext';
import { useGroups } from './useGroups';

interface UploadOptions {
  note?: NoteCreateDefaults;
  task?: TaskCreateDefaults;
  pick?: () => Promise<File[]>;
}

// The draft endpoint accepts a whole selection. Each form checks its own
// attachment limit after the member has chosen where the files belong.
const MAX_DRAFT_FILES = 12;

export function useGroupFileUpload(groupId: MaybeRefOrGetter<string>) {
  const { t } = useI18n();
  const toast = useToast();
  const { findGroup, timeZoneOf } = useGroups();
  const choicesFor = (id: string) =>
    draftChoices(findGroup(id)?.effectivePermissions ?? []);
  const canUpload = computed(() => choicesFor(toValue(groupId)).length > 0);
  const review = useGroupUploadModal();
  const noteForm = useNoteFormModal();
  const taskForm = useTaskFormModal();
  const busy = ref(false);
  // A page change during the picker, upload or analysis must not change groups.
  const target = ref('');
  const upload = useAttachmentUpload(target, TASK_ATTACHMENTS);
  const readFiles = useMutation({
    mutationFn: (attachmentIds: string[]) =>
      unwrap(
        api.POST('/groups/{group_id}/uploads/draft', {
          params: { path: { group_id: target.value } },
          body: {
            attachmentIds,
            today: schoolDayOf(new Date(), timeZoneOf(target.value)),
          },
        }),
      ),
  });

  async function uploadFiles(options: UploadOptions = {}) {
    if (busy.value || !canUpload.value) return;
    busy.value = true;
    const id = toValue(groupId);
    target.value = id;
    try {
      const picked = await (options.pick ?? chooseFiles)();
      if (!picked.length) return;
      const accepted = picked.filter(isAcceptedFile);
      if (!accepted.length)
        return toast.error(t('tasks.errors.file_unsupported'));
      if (accepted.length > MAX_DRAFT_FILES) {
        return toast.error(
          t('groups.errors.too_many_files', { max: MAX_DRAFT_FILES }),
        );
      }

      // Reverting a rotation updates the preview and whichever form receives it.
      const files = shallowRef<TaskFile[]>([]);
      const onFileUpdated = (updated: Upload) => {
        files.value = files.value.map((file) =>
          file.id === updated.id ? updated : file,
        );
      };
      files.value = await upload.uploadFiles(accepted, {
        held: [],
        quota: () => undefined,
        onFileUpdated,
      });
      if (!files.value.length) return;

      const progress = toast.progress(t('groups.upload.reading'), 1);
      let draft: FileDraftDto | undefined;
      try {
        draft = await readFiles.mutateAsync(files.value.map((file) => file.id));
        progress.dismiss();
        draft.turnedFiles.forEach(onFileUpdated);
        upload.announceScans(draft.turnedFiles, { onFileUpdated });
      } catch (error) {
        progress.settle(apiErrorMessage(error, t('groups.errors.read_files')), {
          type: 'error',
        });
      }

      const choose = (kind: FileDraftKind) => {
        if (!choicesFor(id).includes(kind)) return;
        if (kind === 'note') {
          noteForm.openNew(id, {
            local: true,
            confirm: !options.note?.onScreen,
            prefill: {
              ...noteDraftPrefill(draft, options.note?.prefill),
              files,
            },
          });
        } else {
          taskForm.openNew(id, {
            category: kind,
            local: true,
            confirm: !options.task?.onScreen,
            prefill: {
              ...taskDraftPrefill(kind, draft, options.task?.prefill),
              files,
            },
          });
        }
      };
      const choices = choicesFor(id);
      if (!choices.length) return;
      if (choices.length === 1) choose('note');
      else review.open({ draft, files, choices, choose });
    } catch (error) {
      toast.error(apiErrorMessage(error, t('tasks.errors.upload_files')));
    } finally {
      busy.value = false;
    }
  }

  return { busy, canUpload, uploadFiles };
}
