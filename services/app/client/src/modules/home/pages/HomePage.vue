<script setup lang="ts">
import { computed } from 'vue';
import { useSchedule } from '@/modules/schedule/composables/useSchedule';
import TaskDialogs from '@/modules/tasks/components/TaskDialogs.vue';
import TaskSkeleton from '@/modules/tasks/components/TaskSkeleton.vue';
import { provideTasks } from '@/modules/tasks/composables/useTasks';
import HomeDaltonTasks from '@/modules/home/components/HomeDaltonTasks.vue';
import HomeDay from '@/modules/home/components/HomeDay.vue';
import HomeExam from '@/modules/home/components/HomeExam.vue';
import HomeGreeting from '@/modules/home/components/HomeGreeting.vue';
import HomeHomeworkQuestion from '@/modules/home/components/HomeHomeworkQuestion.vue';
import HomeNewTasks from '@/modules/home/components/HomeNewTasks.vue';
import HomeNotes from '@/modules/home/components/HomeNotes.vue';
import HomeScheduleChanges from '@/modules/home/components/HomeScheduleChanges.vue';
import HomeScheduleNext from '@/modules/home/components/HomeScheduleNext.vue';
import HomeSetup from '@/modules/home/components/HomeSetup.vue';
import HomeTasks from '@/modules/home/components/HomeTasks.vue';
import HomeWeek from '@/modules/home/components/HomeWeek.vue';
import { useHomeMoment } from '@/modules/home/composables/useHomeMoment';

// Shared by every module, so a failed load is reported only once and a task
// checked off in one of them is gone from all.
const schedule = useSchedule();
const tasks = provideTasks({
  tab: 'all',
  showOldEntries: false,
  allCourses: false,
  subject: '',
  hideChecked: true,
});

const home = useHomeMoment(schedule, tasks);
const { moment, facts, isSchoolOver } = home;

const today = computed(() => facts.value.today.date);

const SKELETON_TASK_COUNT = 3;
</script>

<template>
  <div class="p-4">
    <HomeGreeting :home="home" :schedule="schedule" class="mb-8" />

    <!-- What belongs on the page depends on the day, so it waits for all of it
         instead of rearranging itself while it loads. -->
    <div v-if="!moment" aria-busy="true">
      <BaseSkeleton width="[8rem]" height="24px" class="mb-3" />
      <TaskSkeleton :count="SKELETON_TASK_COUNT" class="md:-mx-3" />
    </div>

    <template v-else>
      <HomeHomeworkQuestion
        v-if="moment.asksForHomework"
        class="mb-4"
        :today="today"
        :is-school-over="isSchoolOver"
      />

      <div class="flex flex-col gap-8">
        <template v-for="module in moment.modules" :key="module.kind">
          <HomeSetup v-if="module.kind === 'setup'" :setup="home.setup" />
          <HomeTasks
            v-else-if="module.kind === 'tasks'"
            :now="facts.now"
            :today="today"
            :is-school-over="isSchoolOver"
            :due-by="module.dueBy"
            :only-due="module.onlyDue"
            :after-holidays="module.afterHolidays"
            :excluded-id="module.excludedId"
          />
          <HomeDaltonTasks v-else-if="module.kind === 'dalton_tasks'" />
          <HomeNewTasks
            v-else-if="module.kind === 'new_tasks'"
            :since="module.since"
          />
          <HomeExam
            v-else-if="module.kind === 'exam'"
            :exam-id="module.examId"
            :with-notes="module.withNotes"
            :today="today"
          />
          <HomeDay
            v-else-if="module.kind === 'day'"
            :date="module.date"
            :is-today="module.date === today"
            :schedule="schedule"
          />
          <HomeScheduleNext
            v-else-if="module.kind === 'next_lesson'"
            :schedule="schedule"
          />
          <HomeWeek
            v-else-if="module.kind === 'week'"
            :from="module.from"
            :to="module.to"
          />
          <HomeScheduleChanges
            v-else-if="module.kind === 'changes'"
            :schedule="schedule"
          />
          <HomeNotes
            v-else-if="module.kind === 'notes'"
            :since="module.since"
          />
        </template>
      </div>
    </template>

    <TaskDialogs />
  </div>
</template>
