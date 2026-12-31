<script setup lang="ts">
import { useSplitView } from '@/common/composables/useViewport';
import TaskListPage from './TaskListPage.vue';
import { useRoute } from 'vue-router';
import { useGroupCreateContext } from '@/modules/groups/composables/useGroupCreateContext';
import { subjectPrefill } from '@/modules/notes/utils/shelves';
import { provideTasks } from '@/modules/tasks/composables/useTasks';
import TaskDialogs from '@/modules/tasks/components/TaskDialogs.vue';

const split = useSplitView();
const route = useRoute();
const { createFormDefaults, openedItem } = provideTasks();

useGroupCreateContext({
  task: () => ({
    ...createFormDefaults(),
    onScreen: split.value || route.name === 'group-tasks',
  }),
  // A task the member opened lists its course's notes, where a new one lands.
  note: () =>
    route.name === 'group-task' && openedItem.value
      ? { prefill: subjectPrefill(openedItem.value), onScreen: true }
      : {},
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
