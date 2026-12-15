import { computed, type Component } from 'vue';
import { useI18n } from 'vue-i18n';
import { FileUp, ListTodo, Megaphone, NotebookPen } from '@lucide/vue';
import { useAnnouncementFormModal } from '@/modules/announcements/stores/useAnnouncementFormModal';
import { useGroupCreateContextHost } from './useGroupCreateContext';
import {
  groupCreateOptions,
  type GroupCreateOption,
} from '@/modules/groups/utils/groupCreateOptions';
import { useGroups } from './useGroups';
import { useNoteDraft } from '@/modules/notes/composables/useNoteDraft';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';

export interface GroupCreateAction {
  id: GroupCreateOption;
  label: string;
  icon: Component;
  disabled?: boolean;
  run: () => void;
}

/** The plus in the app chrome and search uses the same permissions and page defaults. */
export function useGroupCreateActions(
  groupId?: () => string | null | undefined,
) {
  const { t } = useI18n();
  const { contextGroupId, findGroup } = useGroups();
  const targetGroupId = computed(() => groupId?.() ?? contextGroupId.value);

  const createContext = useGroupCreateContextHost();

  const taskFormModal = useTaskFormModal();
  const noteFormModal = useNoteFormModal();
  const announcementFormModal = useAnnouncementFormModal();
  const { busy: uploadingNotes, uploadNotes } = useNoteDraft(
    () => targetGroupId.value ?? '',
  );

  function openNewTask() {
    const id = targetGroupId.value;
    if (!id) return;
    const defaults = createContext.value?.task?.();
    taskFormModal.openNew(id, {
      category: defaults?.category,
      prefill: defaults?.prefill,
      local: true,
      confirm: !defaults?.onScreen,
    });
  }

  function openNewNote() {
    const id = targetGroupId.value;
    if (!id) return;
    const defaults = createContext.value?.note?.();
    noteFormModal.openNew(id, {
      prefill: defaults?.prefill,
      local: true,
      confirm: !defaults?.onScreen,
    });
  }

  function startUploadNotes() {
    if (!targetGroupId.value) return;
    const defaults = createContext.value?.note?.();
    void uploadNotes({
      prefill: defaults?.prefill,
      confirm: !defaults?.onScreen,
    });
  }

  function openNewAnnouncement() {
    const id = targetGroupId.value;
    if (!id) return;
    announcementFormModal.openFor(id, { local: true, confirm: true });
  }

  return computed<GroupCreateAction[]>(() => {
    const permissions =
      findGroup(targetGroupId.value)?.effectivePermissions ?? [];
    const choices: Record<GroupCreateOption, Omit<GroupCreateAction, 'id'>> = {
      task: {
        label: t('tasks.actions.create'),
        icon: ListTodo,
        run: openNewTask,
      },
      note: {
        label: t('notes.actions.create'),
        icon: NotebookPen,
        run: openNewNote,
      },
      'upload-note': {
        label: t('notes.actions.upload_notes'),
        icon: FileUp,
        disabled: uploadingNotes.value,
        run: startUploadNotes,
      },
      announcement: {
        label: t('announcements.actions.create'),
        icon: Megaphone,
        run: openNewAnnouncement,
      },
    };
    return groupCreateOptions(permissions).map((id) => ({
      id,
      ...choices[id],
    }));
  });
}
