<script setup lang="ts">
import HomeTagline from '@/modules/home/components/HomeTagline.vue';
import HomeHomeworkQuestion from '@/modules/home/components/HomeHomeworkQuestion.vue';
import HomeTasks from '@/modules/home/components/HomeTasks.vue';
import HomeScheduleNext from '@/modules/home/components/HomeScheduleNext.vue';
import HomeScheduleChanges from '@/modules/home/components/HomeScheduleChanges.vue';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import { useSchedule } from '@/modules/schedule/composables/useSchedule';

const { settings: homeSettings } = usePageSettings('home');

// Shared by both sections, so a schedule that fails to load is told about once.
const schedule = useSchedule();

const TASK_COUNT = 3;
</script>

<template>
  <div class="p-4">
    <HomeTagline :show-quote="homeSettings.tagline" class="mb-8!" />

    <HomeHomeworkQuestion v-if="homeSettings.suggestions" class="mb-4" />

    <div class="flex flex-col gap-8">
      <HomeTasks :count="TASK_COUNT" />
      <HomeScheduleNext :schedule="schedule" />
      <HomeScheduleChanges :schedule="schedule" />
    </div>
  </div>
</template>
