<script setup lang="ts">
import { useRoute } from 'vue-router';
import { useGroupCreateContext } from '@/modules/groups/composables/useGroupCreateContext';
import { provideTasks } from '@/modules/tasks/composables/useTasks';
import TaskDialogs from '@/modules/tasks/components/TaskDialogs.vue';

const route = useRoute();
const { createFormDefaults } = provideTasks();

useGroupCreateContext({
  task: () => ({
    ...createFormDefaults(),
    onScreen: route.name === 'group-tasks',
  }),
});
</script>

<template>
  <BasePageStack root-page="TaskListPage" pushed-route="group-task" />

  <TaskDialogs />
</template>
