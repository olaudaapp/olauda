<script setup lang="ts">
import { useSplitView } from '@/common/composables/useViewport';
import TaskListPage from './TaskListPage.vue';
import { useRoute } from 'vue-router';
import { useGroupCreateContext } from '@/modules/groups/composables/useGroupCreateContext';
import { provideTasks } from '@/modules/tasks/composables/useTasks';
import TaskDialogs from '@/modules/tasks/components/TaskDialogs.vue';

const split = useSplitView();
const route = useRoute();
const { createFormDefaults } = provideTasks();

useGroupCreateContext({
  task: () => ({
    ...createFormDefaults(),
    onScreen: split.value || route.name === 'group-tasks',
  }),
});
</script>

<template>
  <BasePageStack
    :detail-parent="split ? TaskListPage : undefined"
    root-page="TaskListPage"
    pushed-route="group-task"
  />

  <TaskDialogs />
</template>
