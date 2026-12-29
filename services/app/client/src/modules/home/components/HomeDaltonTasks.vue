<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useOpenTasks } from '@/modules/home/composables/useOpenTasks';
import HomeSection from './HomeSection.vue';
import TaskCardList from '@/modules/tasks/components/TaskCardList.vue';

const TASK_COUNT = 5;

const { t } = useI18n();
const groupId = useGroupPageId();
const openTasks = useOpenTasks();

const daltonTasks = computed(() =>
  openTasks.value.filter(({ type }) => type === 'dalton'),
);
</script>

<template>
  <HomeSection
    :heading="t('schedule.lesson.dalton_tasks')"
    :to="{
      name: 'group-tasks',
      params: { groupId },
      query: { category: 'assignment', type: 'dalton' },
    }"
  >
    <TaskCardList
      v-if="daltonTasks.length > 0"
      :tasks="daltonTasks.slice(0, TASK_COUNT)"
    />
    <p v-else>
      {{ t('schedule.lesson.no_dalton_tasks') }}
    </p>
  </HomeSection>
</template>
