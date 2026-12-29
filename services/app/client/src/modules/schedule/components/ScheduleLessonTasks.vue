<script setup lang="ts">
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { storeToRefs } from 'pinia';
import { Plus } from '@lucide/vue';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { provideTasks } from '@/modules/tasks/composables/useTasks';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import { isDueInLesson } from '@/modules/tasks/utils/dueLesson';
import { useLessonHomework } from '@/modules/schedule/composables/useLessonHomework';
import { useScheduleDisplay } from '@/modules/schedule/composables/useScheduleDisplay';
import {
  lessonCourseId,
  lessonSubjectId,
} from '@/modules/schedule/utils/lesson';
import type { Lesson } from '@/modules/schedule/types';
import TaskCardList from '@/modules/tasks/components/TaskCardList.vue';
import TaskDialogs from '@/modules/tasks/components/TaskDialogs.vue';
import TaskSkeleton from '@/modules/tasks/components/TaskSkeleton.vue';

const props = defineProps<{
  lesson: Lesson;
  /** The day the lesson takes place, as YYYY-MM-DD. */
  date: string;
  /** Every lesson of that day, with the week's changes applied. */
  dayLessons: readonly Lesson[];
  hasBegun: boolean;
}>();

const { t } = useI18n();
const emptyTextId = useId();
const { user } = storeToRefs(useUserStore());
const groupId = useGroupPageId();
const { timeZoneOf } = useGroups();
const { scheduleConfig } = useScheduleDisplay();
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
    config: scheduleConfig.value,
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
  if (props.lesson.isDalton) {
    taskFormModal.openNew(groupId, {
      category: 'assignment',
      prefill: { type: 'dalton' },
      local: true,
    });
    return;
  }
  taskFormModal.openNew(groupId, {
    local: true,
    prefill: {
      subjectId: lessonSubjectId(props.lesson) ?? undefined,
      courseId: lessonCourseId(props.lesson) ?? undefined,
      dueDate: props.date,
    },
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

/** Without tasks, says there are none only where that is known. */
const emptyText = computed(() => {
  if (props.lesson.isDalton) return t('schedule.lesson.no_dalton_tasks');
  if (homework.value === 'missing')
    return t('schedule.lesson.homework_missing');
  if (isAsked.value) return t('schedule.lesson.homework_question');
  return isHomeworkOpen.value && homework.value !== 'settled'
    ? t('schedule.lesson.no_tasks_yet')
    : t('schedule.lesson.no_tasks');
});

function addHomework() {
  taskFormModal.openNew(groupId, {
    category: 'assignment',
    local: true,
    prefill: {
      type: 'homework',
      subjectId: lessonSubjectId(props.lesson) ?? undefined,
      courseId: lessonCourseId(props.lesson) ?? undefined,
      dueDate: props.date,
    },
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
        :icon="Plus"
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

        <div
          v-else-if="!loading && lessonTasks.length === 0"
          class="flex flex-col items-center gap-3 py-6 text-center"
          :role="isAsked ? 'group' : undefined"
          :aria-labelledby="isAsked ? emptyTextId : undefined"
        >
          <p :id="emptyTextId" class="text-pretty">
            {{ emptyText }}
          </p>
          <div v-if="isAsked" class="flex gap-2">
            <BaseButton surface @click="answer(true)">
              {{ t('common.yes') }}
            </BaseButton>
            <BaseButton surface @click="answer(false)">
              {{ t('common.no') }}
            </BaseButton>
          </div>
          <BaseButton
            v-else-if="homework === 'missing' && canCreate"
            surface
            @click="addHomework"
          >
            {{ t('home.suggestions.homework.actions.new_homework') }}
          </BaseButton>
        </div>
      </template>
    </div>

    <TaskDialogs />
  </BaseSection>
</template>
