<script setup lang="ts">
import DashboardTagline from '@/modules/dashboard/components/DashboardTagline.vue';
import DashboardTasks from '@/modules/dashboard/components/DashboardTasks.vue';
import DashboardSchedule from '@/modules/dashboard/components/DashboardSchedule.vue';
import { usePageSettings } from '@/modules/account/composables/usePageSettings';

const { settings: dashboardSettings } = usePageSettings('dashboard');

const TASK_COUNT = 3;
</script>

<template>
  <div class="p-4">
    <div class="w-full max-w-192 mx-auto mb-8 md:mb-10">
      <DashboardTagline :show-quote="dashboardSettings.tagline" />
    </div>

    <div class="flex flex-col gap-8">
      <DashboardTasks :count="TASK_COUNT" />
      <DashboardSchedule />
    </div>
  </div>
</template>
