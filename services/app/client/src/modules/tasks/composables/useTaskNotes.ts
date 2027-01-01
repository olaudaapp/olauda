import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { ApiError } from '@/api/errors';
import { toastError } from '@/api/toastError';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import type { Task } from '@/modules/tasks/types';
import { updateCachedTask } from '@/modules/tasks/utils/taskQueries';

/** The editor's note on a task, edited in place on the task's own page. */
export function useTaskNotes(groupId: string) {
  const { t } = useI18n();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();

  const editingNoteForId = ref<string | null>(null);
  const noteEditContent = ref('');
  /** What the edited note replaces: the one it started from, or a newer one. */
  let replacedNote = '';

  const noteWrite = useMutation({
    mutationFn: ({
      taskId,
      editorNote,
      replaces,
    }: {
      taskId: string;
      editorNote: string;
      replaces?: string;
    }) =>
      unwrap(
        api.PATCH('/groups/{group_id}/items/{id}/note', {
          params: { path: { group_id: groupId, id: taskId } },
          body: { editorNote, replaces },
        }),
      ),
    onSuccess: ({ editorNote }, { taskId }) =>
      updateCachedTask(queryClient, groupId, taskId, { editorNote }),
  });
  const savingNote = noteWrite.isPending;

  function startEditNote(task: Task) {
    editingNoteForId.value = task.id;
    noteEditContent.value = task.editorNote || '';
    replacedNote = noteEditContent.value;
  }

  function cancelEditNote() {
    editingNoteForId.value = null;
    noteEditContent.value = '';
  }

  /** Whether to replace a remark written since this one was opened. */
  const confirmReplace = () =>
    confirmModal.ask({
      title: t('tasks.confirm_replace_remark.title'),
      content: t('tasks.confirm_replace_remark.description'),
      submitText: t('common.actions.save'),
      danger: true,
    });

  async function saveNote(taskId: string) {
    if (savingNote.value) return;
    try {
      await noteWrite.mutateAsync({
        taskId,
        editorNote: noteEditContent.value,
        replaces: replacedNote,
      });
      cancelEditNote();
    } catch (e) {
      const newer =
        e instanceof ApiError && e.code === 'EDIT_CONFLICT'
          ? e.body?.current
          : null;
      if (newer) {
        if (!(await confirmReplace())) return;
        replacedNote = newer.editorNote;
        return saveNote(taskId);
      }
      toastError(e, t('tasks.errors.save_remark'));
    }
  }

  async function deleteNote(taskId: string) {
    const isConfirmed = await confirmModal.ask({
      title: t('tasks.confirm_delete_remark.title'),
      content: t('tasks.confirm_delete_remark.description'),
      submitText: t('common.actions.delete'),
      danger: true,
    });
    if (!isConfirmed || savingNote.value) return;

    try {
      await noteWrite.mutateAsync({ taskId, editorNote: '' });
    } catch (e) {
      toastError(e, t('tasks.errors.delete_remark'));
    }
  }

  return {
    editingNoteForId,
    noteEditContent,
    savingNote,
    startEditNote,
    cancelEditNote,
    saveNote,
    deleteNote,
  };
}
