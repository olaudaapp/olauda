<script setup lang="ts">
import OverviewTagline from '@/modules/overview/components/OverviewTagline.vue';
import OverviewHomeworkQuestion from '@/modules/overview/components/OverviewHomeworkQuestion.vue';
import OverviewTasks from '@/modules/overview/components/OverviewTasks.vue';
import OverviewScheduleNext from '@/modules/overview/components/OverviewScheduleNext.vue';
import OverviewScheduleChanges from '@/modules/overview/components/OverviewScheduleChanges.vue';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';
import { useSchedule } from '@/modules/schedule/composables/useSchedule';

const { settings: overviewSettings } = usePageSettings('overview');

// Shared by both sections, so a schedule that fails to load is told about once.
const schedule = useSchedule();

const TASK_COUNT = 3;
</script>

<template>
  <div class="p-4">
    <OverviewTagline :show-quote="overviewSettings.tagline" class="mb-8!" />

    <OverviewHomeworkQuestion
      v-if="overviewSettings.suggestions"
      class="mb-4"
    />

    <div class="flex flex-col gap-8">
      <OverviewTasks :count="TASK_COUNT" />
      <OverviewScheduleNext :schedule="schedule" />
      <OverviewScheduleChanges :schedule="schedule" />
    </div>
  </div>
</template>
