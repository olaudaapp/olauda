<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { CheckCircle2, ListTodo } from '@lucide/vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useTasks } from '@/modules/tasks/composables/useTasks';
import type { Task } from '@/modules/tasks/types';
import { schoolDayOf } from '@/modules/tasks/utils/dueDate';
import { useOpenTasks } from '@/modules/home/composables/useOpenTasks';
import {
  selectHomeTasks,
  type HomeTaskSelection,
} from '@/modules/home/utils/homeTasks';
import HomeSection from './HomeSection.vue';
import HomeTaskList from './HomeTaskList.vue';

const props = defineProps<{
  now: Date;
  /** YYYY-MM-DD */
  today: string;
  /** Whether what was due in today's lessons is no longer coming up. */
  isSchoolOver: boolean;
  /** YYYY-MM-DD: tasks due until then take the place of the next ones. */
  dueBy?: string;
  /** Shows nothing at all while nothing is due until then. */
  onlyDue?: boolean;
  /** YYYY-MM-DD: the last day of the holidays the tasks wait behind. */
  afterHolidays?: string;
  excludedId?: string;
}>();

const { t } = useI18n();
const groupId = useGroupPageId();
const { timeZoneOf } = useGroups();

const {
  loading,
  listLoadError,
  reloadList,
  hasAnyItems,
  canCreate,
  openCreateForm,
} = useTasks();
const openTasks = useOpenTasks();

const selection = computed(() =>
  selectHomeTasks(openTasks.value, {
    now: props.now,
    today: props.today,
    isSchoolOver: props.isSchoolOver,
    dueBy: props.dueBy,
    excludedId: props.excludedId,
    timeZone: timeZoneOf(groupId),
  }),
);

/*
 * Checking off the last task that is due says so, where the module would
 * otherwise vanish or fill up with later tasks the moment one is done.
 */
const finishedDays = ref<string[] | null>(null);
watch(selection, (current, previous) => {
  if (current.dueDays) finishedDays.value = null;
  if (current.dueDays || !previous.dueDays) return;
  const openIds = new Set(openTasks.value.map(({ id }) => id));
  // A deadline that passed ends the list too, but nothing is done.
  if (!previous.tasks.some(({ id }) => openIds.has(id))) {
    finishedDays.value = previous.dueDays;
  }
});
watch(
  () => props.dueBy,
  () => (finishedDays.value = null),
);

const shown = computed<HomeTaskSelection>(() =>
  finishedDays.value
    ? { tasks: [], dueDays: finishedDays.value }
    : selection.value,
);

const dayOf = ({ dueDate }: Task) =>
  schoolDayOf(new Date(dueDate), timeZoneOf(groupId));

const waitForSchool = computed(() => {
  const { afterHolidays } = props;
  const { tasks } = shown.value;
  return (
    !!afterHolidays &&
    tasks.length > 0 &&
    tasks.every((task) => dayOf(task) > afterHolidays)
  );
});

const heading = computed(() => {
  if (waitForSchool.value) return t('home.tasks.title_after_holidays');
  const { dueDays } = shown.value;
  if (!dueDays) return t('tasks.list.title');
  if (dueDays.length > 1) return t('home.tasks.title_due_both_days');
  return dueDays[0] === props.today
    ? t('home.tasks.title_due_today')
    : t('home.tasks.title_due_tomorrow');
});

/** The heading names their day already. */
const hidesDueDates = computed(() => shown.value.dueDays?.length === 1);

const isVisible = computed(() => {
  const { tasks, dueDays } = shown.value;
  if (props.onlyDue) return dueDays !== null || listLoadError.value;
  // Next to an exam another module shows, there is no need to say that
  // nothing else is open.
  return tasks.length > 0 || !props.excludedId;
});

const emptyDescription = computed(() => {
  if (hasAnyItems.value) {
    return canCreate.value ? t('home.tasks.empty.description') : '';
  }
  return canCreate.value
    ? t('home.tasks.empty_group.description')
    : t('tasks.empty.description_read_only');
});
</script>

<template>
  <HomeSection
    v-if="isVisible"
    :heading="heading"
    :to="{
      name: 'group-tasks',
      params: { groupId },
      query: { category: 'all' },
    }"
  >
    <HomeTaskList :tasks="shown.tasks" :hide-due-date="hidesDueDates" />

    <p
      v-if="finishedDays"
      class="m-0 flex items-center gap-3 text-on-ghost-muted md:px-3"
    >
      <CheckCircle2 :size="20" class="shrink-0" aria-hidden="true" />
      {{ t('home.tasks.finished') }}
    </p>

    <template v-else-if="!loading && shown.tasks.length === 0">
      <BaseLoadError v-if="listLoadError" @retry="reloadList">
        {{ t('tasks.errors.load') }}
      </BaseLoadError>

      <BaseEmptyState
        v-else
        class="py-4!"
        :icon="hasAnyItems ? CheckCircle2 : ListTodo"
        :primary-action="canCreate ? openCreateForm : undefined"
      >
        {{
          hasAnyItems
            ? t('home.tasks.empty.title')
            : t('home.tasks.empty_group.title')
        }}
        <template v-if="emptyDescription" #message>
          {{ emptyDescription }}
        </template>
        <template #primary-action-label>{{
          t('tasks.actions.create')
        }}</template>
      </BaseEmptyState>
    </template>
  </HomeSection>
</template>
