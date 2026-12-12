<script setup lang="ts">
import HomeTagline from '@/modules/home/components/HomeTagline.vue';
import HomeHomeworkQuestion from '@/modules/home/components/HomeHomeworkQuestion.vue';
import HomeQuickAdd from '@/modules/home/components/HomeQuickAdd.vue';
import HomeTasks from '@/modules/home/components/HomeTasks.vue';
import HomeScheduleNext from '@/modules/home/components/HomeScheduleNext.vue';
import HomeScheduleChanges from '@/modules/home/components/HomeScheduleChanges.vue';
import { useSchedule } from '@/modules/schedule/composables/useSchedule';

// Share the schedule so a failed load is reported only once.
const schedule = useSchedule();

const TASK_COUNT = 3;
</script>

<template>
  <div class="p-4">
    <HomeTagline :schedule="schedule" class="mb-8!" />

    <HomeQuickAdd class="mb-4" />

    <HomeHomeworkQuestion class="mb-4" />

    <div class="flex flex-col gap-8">
      <HomeTasks :count="TASK_COUNT" />
      <HomeScheduleNext :schedule="schedule" />
      <HomeScheduleChanges :schedule="schedule" />
    </div>
  </div>
</template>
