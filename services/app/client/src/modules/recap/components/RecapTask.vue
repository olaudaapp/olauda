<script setup lang="ts">
import type { DayTask } from '@/modules/schedule/utils/dayItems';
import TaskCard from '@/modules/tasks/components/TaskCard.vue';
import { useTasks } from '@/modules/tasks/composables/useTasks';
import type { TaskMenuAction } from '@/modules/tasks/types';

const props = defineProps<{
  entry: DayTask;
  /** Below its lesson, which names the subject already. */
  hideSubject?: boolean;
}>();

const emit = defineEmits<{
  /** It is about to move into the archive or out of it, by hand. */
  archive: [];
}>();

const {
  user,
  openMenuId,
  onMenuAction,
  archiveItem,
  canStopSharing,
  canDelete,
  canAttachFiles,
  isChecked,
  toggleCheck,
  completedByOthers,
  isPinned,
  triggerFileDrop,
} = useTasks();

function onSwipe() {
  emit('archive');
  void archiveItem(props.entry.task, props.entry.archived);
}

function onMenu(action: TaskMenuAction) {
  if (action === 'archive') emit('archive');
  void onMenuAction(action, props.entry.task, props.entry.archived);
}
</script>

<!-- A task of the recap, which does all it does in the task list. -->
<template>
  <TaskCard
    :item="entry.task"
    show-category
    :hide-subject="hideSubject"
    :list-query="entry.archived ? { archived: 'true' } : undefined"
    :is-archive-view="entry.archived"
    :is-checked="isChecked(entry.task.id)"
    :completed-by-others="completedByOthers(entry.task.id)"
    :is-pinned="isPinned(entry.task.id)"
    :is-menu-open="openMenuId === entry.task.id"
    :can-check="!!user"
    :can-attach-files="canAttachFiles"
    :can-stop-sharing="canStopSharing(entry.task)"
    :can-delete="canDelete(entry.task)"
    @toggle-check="toggleCheck(entry.task)"
    @swipe="onSwipe"
    @menu-action="onMenu"
    @open-menu="openMenuId = entry.task.id"
    @close-menu="openMenuId = null"
    @file-drop="(files) => triggerFileDrop(entry.task, files)"
  />
</template>
