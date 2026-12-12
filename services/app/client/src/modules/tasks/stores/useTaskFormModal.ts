import { defineStore } from 'pinia';
import { useModalState } from '@/common/composables/useModalState';
import type { Task, TaskCategory, TaskPrefill } from '@/modules/tasks/types';

export interface TaskFormOptions {
  category?: TaskCategory;
  /** Opened from the group's own page, which already tells the group. */
  local?: boolean;
  /** Confirms creation with a toast when the new task isn't shown on screen. */
  confirm?: boolean;
  prefill?: TaskPrefill;
}

interface TaskFormPayload {
  /** Fixed when the form opens, so navigating away cannot retarget it. */
  groupId: string;
  item: Task | null;
  category: TaskCategory;
  local: boolean;
  confirm: boolean;
  prefill: TaskPrefill;
}

export const useTaskFormModal = defineStore('task-form-modal', () => {
  const modal = useModalState<TaskFormPayload>();

  function openNew(
    groupId: string,
    {
      category = 'assignment',
      local = false,
      confirm = !local,
      prefill = {},
    }: TaskFormOptions = {},
  ) {
    modal.open({ groupId, item: null, category, local, confirm, prefill });
  }

  function openEdit(groupId: string, item: Task) {
    modal.open({
      groupId,
      item,
      category: item.category,
      local: false,
      confirm: false,
      prefill: {},
    });
  }

  return { ...modal, openNew, openEdit };
});
