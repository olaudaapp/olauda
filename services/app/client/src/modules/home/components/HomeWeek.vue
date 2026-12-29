<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { parseIsoDate } from '@/common/utils/isoDate';
import { formatWeekday, weekdayOf } from '@/modules/schedule/utils/weekday';
import { taskRoute } from '@/modules/tasks/utils/routes';
import { useOpenTasks } from '@/modules/home/composables/useOpenTasks';
import { tasksByDay } from '@/modules/home/utils/homeTasks';
import HomeSection from './HomeSection.vue';

const props = defineProps<{
  /** YYYY-MM-DD, both days included. */
  from: string;
  to: string;
}>();

const { t, locale } = useI18n();
const groupId = useGroupPageId();
const { timeZoneOf } = useGroups();
const openTasks = useOpenTasks();

const days = computed(() =>
  tasksByDay(openTasks.value, {
    from: props.from,
    to: props.to,
    timeZone: timeZoneOf(groupId),
  }).map(({ date, tasks }) => ({
    date,
    name: formatWeekday(weekdayOf(parseIsoDate(date)), locale.value),
    tasks,
  })),
);
</script>

<!-- Which days of the week hold something, so none of it comes as a surprise. -->
<template>
  <HomeSection
    v-if="days.length > 0"
    :heading="t('home.week.title')"
    :to="{
      name: 'group-tasks',
      params: { groupId },
      query: { category: 'all' },
    }"
  >
    <dl class="flex flex-col gap-3">
      <div
        v-for="{ date, name, tasks } in days"
        :key="date"
        class="flex items-baseline gap-4"
      >
        <dt class="w-28 shrink-0 text-on-ghost-muted">{{ name }}</dt>
        <dd class="flex min-w-0 flex-1 flex-col gap-1">
          <RouterLink
            v-for="task in tasks"
            :key="task.id"
            :to="taskRoute(groupId, task.id)"
            class="truncate text-on-ghost underline-offset-[0.125em] hover:underline"
            :class="{ 'font-bold': task.category === 'exam' }"
          >
            {{ task.title }}
          </RouterLink>
        </dd>
      </div>
    </dl>
  </HomeSection>
</template>
