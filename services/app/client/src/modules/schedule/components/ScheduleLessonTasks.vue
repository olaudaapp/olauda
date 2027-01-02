<script setup lang="ts">
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { PlusIcon } from '@/common/icons';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { provideTasks } from '@/modules/tasks/composables/useTasks';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import { isDueInLesson } from '@/modules/tasks/utils/dueLesson';
import { isHomework } from '@/modules/tasks/utils/taskTypes';
import { useLessonHomework } from '@/modules/schedule/composables/useLessonHomework';
import type { Lesson, ScheduleConfig } from '@/modules/schedule/types';
import TaskCardList from '@/modules/tasks/components/TaskCardList.vue';
import TaskDialogs from '@/modules/tasks/components/TaskDialogs.vue';
import TaskSkeleton from '@/modules/tasks/components/TaskSkeleton.vue';
import { lessonTaskDefaults } from '@/modules/schedule/utils/lessonPrefill';

const props = defineProps<{
  lesson: Lesson;
  /** The day the lesson takes place, as YYYY-MM-DD. */
  date: string;
  /** Every lesson of that day, with the week's changes applied. */
  dayLessons: readonly Lesson[];
  /** When the periods of that day start and end. */
  times: ScheduleConfig;
  hasBegun: boolean;
}>();

const { t } = useI18n();
const messageId = useId();
const { user } = storeToRefs(useUserStore());
const groupId = useGroupPageId();
const { timeZoneOf } = useGroups();
const taskFormModal = useTaskFormModal();

// The open tasks, in the task list's order: pinned ones first, then by due date.
const {
  loading,
  initialLoad,
  listLoadError,
  reloadList,
  showOldEntries,
  filteredItems,
  dismissedItems,
  canCreate,
} = provideTasks({
  tab: 'all',
  type: '',
  showOldEntries: false,
  allCourses: false,
  subject: '',
  hideChecked: false,
});

/*
 * A Dalton lesson is time to work on any Dalton task, so it lists all that
 * are open. Any other lesson lists the tasks due in it.
 */
const lessonTasks = computed(() => {
  const lessonOnDate = {
    lesson: props.lesson,
    date: props.date,
    dayLessons: props.dayLessons,
    config: props.times,
  };
  const courses = user.value?.courses ?? [];
  const timeZone = timeZoneOf(groupId);
  return filteredItems.value.filter(
    (task) =>
      !dismissedItems.has(task.id) &&
      (props.lesson.isDalton
        ? task.type === 'dalton'
        : isDueInLesson(task, lessonOnDate, courses, timeZone)),
  );
});

function addTask() {
  taskFormModal.openNew(groupId, {
    ...lessonTaskDefaults(props.lesson, props.date),
    local: true,
  });
}

/** Whether homework can still be due in it that nobody has added. */
const isHomeworkOpen = computed(
  () => !props.hasBegun && !props.lesson.cancelled && !props.lesson.isDalton,
);
const {
  checking: checkingHomework,
  homework,
  isAsked,
  answer,
} = useLessonHomework(
  () => props.lesson,
  () => props.date,
  isHomeworkOpen,
);

/**
 * What is open about the homework due in the lesson. Homework among the tasks
 * settles it, while any other task says nothing about it. The member's private
 * one doesn't either, as the others know nothing of it.
 */
const openHomework = computed(() => {
  if (lessonTasks.value.some((task) => isHomework(task) && !task.private)) {
    return null;
  }
  if (homework.value === 'missing') return 'missing';
  return isAsked.value ? 'asked' : null;
});

/** Without tasks, says there are none only where that is known. */
const message = computed(() => {
  if (openHomework.value === 'missing')
    return t('schedule.lesson.homework_missing');
  if (openHomework.value === 'asked')
    return t('schedule.lesson.homework_question');
  if (lessonTasks.value.length > 0) return null;
  if (props.lesson.isDalton) return t('schedule.lesson.no_dalton_tasks');
  return isHomeworkOpen.value && homework.value !== 'settled'
    ? t('schedule.lesson.no_tasks_yet')
    : t('schedule.lesson.no_tasks');
});

function addHomework() {
  const { prefill } = lessonTaskDefaults(props.lesson, props.date);
  taskFormModal.openNew(groupId, {
    category: 'assignment',
    prefill: { ...prefill, type: 'homework' },
    local: true,
  });
}

const showSkeleton = computed(
  () =>
    (loading.value && initialLoad.value) ||
    (checkingHomework.value && lessonTasks.value.length === 0),
);

// As tall as one card and as the line saying there is none, the usual results.
const SKELETON_COUNT = 1;
</script>

<template>
  <BaseSection
    :title="
      lesson.isDalton
        ? t('schedule.lesson.dalton_tasks')
        : t('schedule.lesson.tasks')
    "
  >
    <template #action>
      <BaseButton
        v-if="canCreate"
        variant="ghost"
        :icon="PlusIcon"
        @click="addTask"
      >
        {{ t('schedule.actions.add_task') }}
      </BaseButton>
    </template>
    <div class="relative flex flex-col">
      <TaskSkeleton
        v-if="showSkeleton"
        :count="SKELETON_COUNT"
        class="md:-mx-3"
      />

      <template v-else>
        <TaskCardList
          :tasks="lessonTasks"
          :loading="showSkeleton"
          :show-category="!lesson.isDalton"
          :show-type="!lesson.isDalton"
          :is-archive="showOldEntries"
        />

        <BaseLoadError
          v-if="!loading && listLoadError && lessonTasks.length === 0"
          @retry="reloadList"
        >
          {{ t('tasks.errors.load') }}
        </BaseLoadError>

        <BaseReveal v-else :show="!loading && !!message">
          <div
            class="flex flex-col items-center gap-3 py-6 text-center"
            :role="openHomework === 'asked' ? 'group' : undefined"
            :aria-labelledby="openHomework === 'asked' ? messageId : undefined"
          >
            <p :id="messageId" class="text-pretty">
              {{ message }}
            </p>
            <div v-if="openHomework === 'asked'" class="flex gap-2">
              <BaseButton surface @click="answer(true)">
                {{ t('common.yes') }}
              </BaseButton>
              <BaseButton surface @click="answer(false)">
                {{ t('common.no') }}
              </BaseButton>
            </div>
            <BaseButton
              v-else-if="openHomework === 'missing' && canCreate"
              surface
              @click="addHomework"
            >
              {{ t('home.suggestions.homework.actions.new_homework') }}
            </BaseButton>
          </div>
        </BaseReveal>
      </template>
    </div>

    <TaskDialogs />
  </BaseSection>
</template>
