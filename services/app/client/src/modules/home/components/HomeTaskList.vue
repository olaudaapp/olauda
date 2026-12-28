<script setup lang="ts">
import { computed } from 'vue';
import TaskCard from '@/modules/tasks/components/TaskCard.vue';
import { useTasks } from '@/modules/tasks/composables/useTasks';
import type { Task } from '@/modules/tasks/types';
import { useCardEntrance } from '@/common/composables/useCardEntrance';
import { collapseHeight } from '@/common/utils/collapse';

const props = defineProps<{
  tasks: readonly Task[];
  /** For a list whose heading already says when they are due. */
  hideDueDate?: boolean;
}>();

const {
  user,
  loading,
  openMenuId,
  onMenuAction,
  archiveItem,
  useListTransitions,
  canStopSharing,
  canDelete,
  canAttachFiles,
  isChecked,
  toggleCheck,
  completedByOthers,
  isPinned,
  triggerFileDrop,
} = useTasks();

// Stays in the flow while it folds away, so the rows below follow it up.
function collapseLeavingRow(el: Element, done: () => void) {
  if (!useListTransitions.value) done();
  else collapseHeight(el as HTMLElement, done);
}

const {
  isEntering: isCardEntering,
  handleEntranceEnd: handleCardAnimationEnd,
} = useCardEntrance(
  computed(() => props.tasks.map((task) => task.id)),
  loading,
);
</script>

<template>
  <TransitionGroup
    :css="useListTransitions"
    name="task-list"
    tag="div"
    class="relative -mx-4 flex flex-col md:-mx-3"
    @leave="collapseLeavingRow"
  >
    <!-- The fragment key prefixes both children's keys, so a separator
         folds away with the card below it and the next one takes over. -->
    <template v-for="(task, index) in tasks" :key="task.id">
      <div
        v-if="index > 0"
        class="separator ml-12 mr-4 md:ml-11 md:mr-3"
        :class="{ 'animate-enter': isCardEntering(task.id) }"
      ></div>
      <TaskCard
        :class="{ 'animate-enter': isCardEntering(task.id) }"
        :item="task"
        show-category
        :hide-due-date="hideDueDate"
        :is-archive-view="false"
        :is-checked="isChecked(task.id)"
        :completed-by-others="completedByOthers(task.id)"
        :is-pinned="isPinned(task.id)"
        :is-menu-open="openMenuId === task.id"
        :can-check="!!user"
        :can-attach-files="canAttachFiles"
        :can-stop-sharing="canStopSharing(task)"
        :can-delete="canDelete(task)"
        @toggle-check="toggleCheck(task)"
        @swipe="archiveItem(task)"
        @menu-action="(action) => onMenuAction(action, task)"
        @open-menu="openMenuId = task.id"
        @close-menu="openMenuId = null"
        @file-drop="(files) => triggerFileDrop(task, files)"
        @animationend="handleCardAnimationEnd($event, task.id)"
      />
    </template>
  </TransitionGroup>
</template>

<style scoped>
.task-list-leave-active {
  animation: none !important;
}

.task-list-move {
  transition: transform 0.5s cubic-bezier(0.25, 1, 0.5, 1);
}
</style>
