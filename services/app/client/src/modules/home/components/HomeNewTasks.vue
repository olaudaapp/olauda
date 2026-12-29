<script setup lang="ts">
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useOpenTasks } from '@/modules/home/composables/useOpenTasks';
import { addedByOthersSince } from '@/modules/home/utils/news';
import HomeSection from './HomeSection.vue';
import TaskCardList from '@/modules/tasks/components/TaskCardList.vue';

const props = defineProps<{ since: Date }>();

const TASK_COUNT = 5;

const { t } = useI18n();
const groupId = useGroupPageId();
const { user } = storeToRefs(useUserStore());
const openTasks = useOpenTasks();

const newTasks = computed(() =>
  addedByOthersSince(openTasks.value, props.since, user.value?.id),
);
</script>

<!-- What the group added while the member was away, soonest due first. -->
<template>
  <HomeSection
    v-if="newTasks.length > 0"
    :heading="t('home.new_tasks.title')"
    :to="{
      name: 'group-tasks',
      params: { groupId },
      query: { category: 'all' },
    }"
  >
    <TaskCardList :tasks="newTasks.slice(0, TASK_COUNT)" />
  </HomeSection>
</template>
