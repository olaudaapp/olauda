import {
  ref,
  computed,
  watch,
  onMounted,
  provide,
  inject,
  type InjectionKey,
} from 'vue';
import { useSplitView } from '@/common/composables/useViewport';
import { useRoute } from 'vue-router';
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import { useEventListener } from '@vueuse/core';
import { useQueryClient } from '@tanstack/vue-query';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useSubjectStore } from '@/modules/courses/stores/useSubjectStore';
import { useEnrolledCourses } from '@/modules/courses/composables/useEnrolledCourses';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useToast } from '@/common/composables/useToast';
import { apiErrorMessage } from '@/api/errors';
import { useTaskFileUpload } from './useTaskFileUpload';
import { useTaskPermissions } from './useTaskPermissions';
import { subjectLabel } from '@/modules/courses/utils/subjectLabels';
import type { Task, TaskMenuAction } from '@/modules/tasks/types';
import { taskKeys } from '@/modules/tasks/utils/taskQueries';
import { categoryOfType } from '@/modules/tasks/utils/taskTypes';

import { useTaskFilters, type TaskFilters } from './useTaskFilters';
import { useTaskMarks } from './useTaskMarks';
import { useTaskCompletions } from './useTaskCompletions';
import { useTaskDismissals } from './useTaskDismissals';
import { useTaskItems } from './useTaskItems';
import { useTaskDueOrder } from './useTaskDueOrder';
import { useTaskListView } from './useTaskListView';
import { useOpenedTask } from './useOpenedTask';
import { useTaskActions } from './useTaskActions';
import { useTaskNotes } from './useTaskNotes';
import { useTaskFiles } from './useTaskFiles';

export type { TaskFilters };

/** Lets the menu start closing before the card it belongs to folds away. */
const MENU_CLOSE_MS = 200;

function createTasks(fixedFilters: Partial<TaskFilters>) {
  const route = useRoute();
  const subjectStore = useSubjectStore();
  const { userSubjectsFirst } = useEnrolledCourses(() => subjectStore.subjects);
  const taskFormModal = useTaskFormModal();
  const { user, isLoggedIn } = storeToRefs(useUserStore());
  const groupId = useGroupPageId();
  const { findGroup } = useGroups();
  const fileUpload = useTaskFileUpload(groupId);
  const permissions = useTaskPermissions(groupId);
  const toast = useToast();
  const queryClient = useQueryClient();
  const i18n = useI18n();
  const t = i18n.t.bind(i18n);
  const te = i18n.te.bind(i18n);

  const split = useSplitView();
  const linkedId = computed(() =>
    route.name === 'group-task' && typeof route.params.taskId === 'string'
      ? route.params.taskId
      : null,
  );
  const personalizationEnabled = computed(
    () => findGroup(groupId)?.personalized ?? false,
  );

  const filters = useTaskFilters(fixedFilters);
  const showPersonalized = computed(
    () => personalizationEnabled.value && !filters.allCourses.value,
  );
  const { tab, typeFilter, showOldEntries, subjectFilter, hideChecked } =
    filters;
  const marks = useTaskMarks(groupId, isLoggedIn);
  const completions = useTaskCompletions(groupId, isLoggedIn);
  const dismissals = useTaskDismissals({
    showOldEntries,
    hideChecked,
    isNaturallyOld: marks.isNaturallyOld,
  });
  const taskItems = useTaskItems(groupId, filters.filters, showPersonalized);
  const dueOrder = useTaskDueOrder(groupId, taskItems.items, showPersonalized);
  const listView = useTaskListView({
    items: dueOrder.orderedItems,
    hideChecked,
    isChecked: marks.isChecked,
    isPinned: marks.isPinned,
    pendingCheckRemovals: dismissals.pendingCheckRemovals,
  });
  const visibleItems = computed(() =>
    listView.limitedItems.value.filter(
      (task) => !dismissals.dismissedItems.has(task.id),
    ),
  );
  // Waits for the due order, so a cold load does not re-sort the cards once
  // the schedule changes arrive.
  const loading = computed(
    () =>
      taskItems.loading.value || marks.loading.value || dueOrder.settling.value,
  );

  const hasLoadedOnce = ref(false);
  watch(
    loading,
    (isLoading) => {
      if (!isLoading) hasLoadedOnce.value = true;
    },
    { immediate: true },
  );
  const initialLoad = computed(
    () => !hasLoadedOnce.value || taskItems.initialLoad.value,
  );

  // In split view, once a task is shown in the detail pane it stays open
  // across filter changes (and when checking archives it) until the user
  // opens another task or the shown one is archived or deleted.
  const retainedTaskId = ref<string | null>(null);
  const openedItemId = computed(() =>
    split.value && route.name === 'group-tasks'
      ? (retainedTaskId.value ??
        (loading.value ? null : (visibleItems.value[0]?.id ?? null)))
      : linkedId.value,
  );
  const opened = useOpenedTask({
    groupId,
    openedItemId,
    findInList: taskItems.findInList,
    listUpdatedAt: taskItems.updatedAt,
  });

  watch(
    [split, () => opened.openedItem.value?.id ?? null],
    ([isSplit, itemId]) => {
      if (!isSplit) {
        retainedTaskId.value = null;
        return;
      }
      if (itemId && !dismissals.dismissedItems.has(itemId)) {
        retainedTaskId.value = itemId;
      }
    },
    { immediate: true },
  );

  watch(opened.openedItemError, (error) => {
    if (error === 'not-found') retainedTaskId.value = null;
  });

  const actions = useTaskActions(groupId);
  async function deleteItem(id: string) {
    const deleted = await actions.deleteItem(id);
    if (deleted && retainedTaskId.value === id) retainedTaskId.value = null;
    return deleted;
  }
  const notes = useTaskNotes(groupId);
  const files = useTaskFiles({ isLoggedIn, fileUpload, permissions });

  const openMenuId = ref<string | null>(null);
  const infoItem = ref<Task | null>(null);

  useEventListener(document, 'click', () => {
    openMenuId.value = null;
  });

  function toggleCheck(task: Task) {
    if (!isLoggedIn.value) return;
    const isNowChecked = !marks.isChecked(task.id);
    marks.setChecked(task, isNowChecked);
    if (isNowChecked) {
      dismissals.followCheck(task);
    } else {
      dismissals.restore(task.id);
    }
  }

  const statusNotSaved = (error: unknown) =>
    toast.error(apiErrorMessage(error, t('tasks.errors.save_status')));

  marks.onCheckReverted(({ task, checked, error }) => {
    dismissals.followRevertedCheck(task, checked);
    statusNotSaved(error);
  });

  marks.onPinReverted(({ error }) => statusNotSaved(error));

  async function archiveItem(task: Task, archived = showOldEntries.value) {
    const wasRetained = retainedTaskId.value === task.id;
    dismissals.dismiss(task.id);
    if (wasRetained) retainedTaskId.value = null;
    const refused = await marks.setInArchive(task, !archived);
    if (!refused) return;
    dismissals.restore(task.id);
    if (wasRetained && !retainedTaskId.value) retainedTaskId.value = task.id;
    statusNotSaved(refused.error);
  }

  /**
   * Moves a task into the archive or out of it by where the task is, not by
   * which of the two the list shows: an opened task may be in either.
   */
  async function toggleArchive(task: Task) {
    const isInArchive = marks.isInArchive(task);
    if (isInArchive === showOldEntries.value) return archiveItem(task);
    const refused = await marks.setInArchive(task, !isInArchive);
    if (refused) {
      statusNotSaved(refused.error);
      return;
    }
    // It joins the list, which may still hide it from an earlier dismissal.
    dismissals.restore(task.id);
    await queryClient.invalidateQueries({ queryKey: taskKeys.lists(groupId) });
  }

  function editItem(task: Task) {
    taskFormModal.openEdit(groupId, task);
  }

  function createFormDefaults() {
    const category =
      tab.value !== 'all'
        ? tab.value
        : typeFilter.value
          ? categoryOfType(typeFilter.value)
          : undefined;
    return {
      category,
      prefill: typeFilter.value ? { type: typeFilter.value } : {},
    };
  }

  function openCreateForm() {
    taskFormModal.openNew(groupId, {
      ...createFormDefaults(),
      local: true,
    });
  }

  async function onMenuAction(
    action: TaskMenuAction,
    task: Task,
    archived = showOldEntries.value,
  ) {
    openMenuId.value = null;
    switch (action) {
      case 'archive':
        await new Promise((resolve) => setTimeout(resolve, MENU_CLOSE_MS));
        return archiveItem(task, archived);
      case 'files':
        return files.triggerFileUpload(task);
      case 'edit':
        return editItem(task);
      case 'addNote':
        return notes.startEditNote(task);
      case 'delete':
        return deleteItem(task.id);
      case 'report':
        return actions.reportItem(task);
      case 'pin':
        return marks.togglePin(task);
      case 'share':
        return actions.shareItem(task);
      case 'stopSharing':
        return actions.stopSharingItem(task);
      case 'info':
        infoItem.value = task;
    }
  }

  const subjectOptions = computed(() => [
    { label: t('tasks.filters.all_subjects'), value: '' },
    ...userSubjectsFirst(subjectStore.subjects).map((s) => ({
      label: subjectLabel(s.name, t, te),
      value: s.id,
    })),
  ]);

  watch([filters.filters, showPersonalized], () => {
    dismissals.clear();
    listView.resetVisibleCount();
  });

  // What the server lists, such as whether checked tasks are left out,
  // depends on who asks.
  watch(isLoggedIn, (loggedIn) => {
    retainedTaskId.value = null;
    if (!loggedIn) dismissals.clear();
    void taskItems.reloadList();
  });

  onMounted(() => {
    void subjectStore.loadSubjects(groupId);
  });

  return {
    user,
    loading,
    initialLoad,
    marksLoading: marks.loading,
    completionsLoading: completions.loading,
    tab,
    typeFilter,
    subjectFilter,
    showOldEntries,
    allCourses: filters.allCourses,
    personalizationEnabled,
    showPersonalized,
    hiddenByCourses: taskItems.hiddenByCourses,
    hasAnyItems: taskItems.hasAnyItems,
    listLoadError: taskItems.loadError,
    reloadList: taskItems.reloadList,
    subjectOptions,
    goTab: filters.goTab,
    goType: filters.goType,
    resetFilters: filters.resetFilters,
    listQuery: filters.listQuery,
    visibleCount: listView.visibleCount,
    filteredItems: listView.filteredItems,
    limitedItems: listView.limitedItems,
    visibleItems,
    retainedTaskId,
    openedItemId,
    hasMoreItems: listView.hasMoreItems,
    showMore: listView.showMore,
    dismissedItems: dismissals.dismissedItems,
    useListTransitions: dismissals.useListTransitions,
    openMenuId,
    infoItem,
    onMenuAction,
    openedItem: opened.openedItem,
    openedItemError: opened.openedItemError,
    retryOpenedItem: opened.retryOpenedItem,
    ...permissions,
    createFormDefaults,
    openCreateForm,
    isChecked: marks.isChecked,
    toggleCheck,
    completedByOthers: completions.completedByOthers,
    isPinned: marks.isPinned,
    togglePin: marks.togglePin,
    isInArchive: marks.isInArchive,
    archiveItem,
    toggleArchive,
    deleteItem,
    canStopSharing: actions.canStopSharing,
    shareItem: actions.shareItem,
    showReportConfirm: actions.showReportConfirm,
    reportCategory: actions.reportCategory,
    reportReason: actions.reportReason,
    doReport: actions.doReport,
    cancelReport: actions.cancelReport,
    editingNoteForId: notes.editingNoteForId,
    noteEditContent: notes.noteEditContent,
    savingNote: notes.savingNote,
    startEditNote: notes.startEditNote,
    cancelEditNote: notes.cancelEditNote,
    saveNote: notes.saveNote,
    deleteNote: notes.deleteNote,
    fileMenu: files.fileMenu,
    infoFile: files.infoFile,
    closeFileMenu: files.closeFileMenu,
    openFileInfo: files.openFileInfo,
    triggerFileUpload: files.triggerFileUpload,
    triggerFileDrop: files.triggerFileDrop,
    triggerFileDelete: files.triggerFileDelete,
    handleFileContextMenu: files.handleFileContextMenu,
  };
}

export type Tasks = ReturnType<typeof createTasks>;

// Shared via the global symbol registry so Vite HMR reloading this module
// does not mismatch the key already provided by a kept-alive TaskLayout.
const TASKS_KEY: InjectionKey<Tasks> = Symbol.for('olauda:tasks');

/**
 * Owned by the tasks page, so the list and a task opened from it share one
 * state: checks, pins and notes changed on either show on both, and the list
 * is still loaded and filtered when the task is closed again. Home owns one
 * of its own for its task cards.
 */
export function provideTasks(fixedFilters: Partial<TaskFilters> = {}): Tasks {
  const tasks = createTasks(fixedFilters);
  provide(TASKS_KEY, tasks);
  return tasks;
}

export function useTasks(): Tasks {
  const tasks = inject(TASKS_KEY);
  if (!tasks) throw new Error('useTasks() used outside the tasks page');
  return tasks;
}
