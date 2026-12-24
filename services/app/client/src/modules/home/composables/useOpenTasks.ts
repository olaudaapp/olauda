import { computed } from 'vue';
import { useTasks } from '@/modules/tasks/composables/useTasks';

/** The member's open tasks in the task list's order: pinned ones first, then by due date. */
export function useOpenTasks() {
  const { filteredItems, dismissedItems } = useTasks();
  return computed(() =>
    filteredItems.value.filter(({ id }) => !dismissedItems.has(id)),
  );
}
