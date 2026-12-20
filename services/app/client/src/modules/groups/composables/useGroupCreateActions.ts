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
import { useGroupFileUpload } from './useGroupFileUpload';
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
  const { busy: uploading, uploadFiles } = useGroupFileUpload(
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

  function startUpload() {
    if (!targetGroupId.value) return;
    void uploadFiles({
      note: createContext.value?.note?.(),
      task: createContext.value?.task?.(),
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
      'upload-files': {
        label: t('groups.actions.upload_files'),
        icon: FileUp,
        disabled: uploading.value,
        run: startUpload,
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
