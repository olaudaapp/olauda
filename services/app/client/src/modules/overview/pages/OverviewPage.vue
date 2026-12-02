<script setup lang="ts">
import OverviewTagline from '@/modules/overview/components/OverviewTagline.vue';
import OverviewHomeworkQuestion from '@/modules/overview/components/OverviewHomeworkQuestion.vue';
import OverviewTasks from '@/modules/overview/components/OverviewTasks.vue';
import OverviewSchedule from '@/modules/overview/components/OverviewSchedule.vue';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';

const { settings: overviewSettings } = usePageSettings('overview');

const TASK_COUNT = 3;
</script>

<template>
  <div class="p-4">
    <div class="relative mb-4">
      <OverviewTagline :show-quote="overviewSettings.tagline" />
    </div>

    <OverviewHomeworkQuestion
      v-if="overviewSettings.suggestions"
      class="mb-8"
    />

    <div class="flex flex-col gap-8">
      <OverviewTasks :count="TASK_COUNT" />
      <OverviewSchedule />
    </div>
  </div>
</template>
