<script setup lang="ts">
import { computed } from 'vue';
import TaskCard from '@/modules/tasks/components/TaskCard.vue';
import { useTasks } from '@/modules/tasks/composables/useTasks';
import type { Task } from '@/modules/tasks/types';
import { useCardEntrance } from '@/common/composables/useCardEntrance';

const props = withDefaults(
  defineProps<{
    tasks: readonly Task[];
    /** For a list whose heading already says when they are due. */
    hideDueDate?: boolean;
    showCategory?: boolean;
    showType?: boolean;
    /** Lists tasks of a day long over, which an archive would. */
    isArchive?: boolean;
    /** While tasks load for the first time, none of them enters. */
    loading?: boolean;
  }>(),
  { showCategory: true, showType: true, isArchive: false },
);

const { loading: tasksLoading, useListTransitions } = useTasks();

const {
  isEntering: isCardEntering,
  handleEntranceEnd: handleCardAnimationEnd,
} = useCardEntrance(
  computed(() => props.tasks.map((task) => task.id)),
  computed(() => props.loading || tasksLoading.value),
);
</script>

<template>
  <BaseCollapseList
    :animated="useListTransitions"
    tag="div"
    class="relative isolate row-bleed"
  >
    <!-- The fragment key prefixes both children's keys, so a separator
         folds away with the card below it and the next one takes over. -->
    <template v-for="(task, index) in tasks" :key="task.id">
      <div
        v-if="index > 0"
        class="separator-task"
        :class="{ 'animate-enter': isCardEntering(task.id) }"
      ></div>
      <TaskCard
        :class="{ 'animate-enter': isCardEntering(task.id) }"
        :item="task"
        :show-category="showCategory"
        :show-type="showType"
        :hide-due-date="hideDueDate"
        :archived="isArchive"
        @animationend="handleCardAnimationEnd($event, task.id)"
      />
    </template>
  </BaseCollapseList>
</template>
