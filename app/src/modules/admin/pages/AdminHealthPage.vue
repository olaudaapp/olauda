<script setup lang="ts">
import AdminCleanupJobs from '@/modules/admin/components/AdminCleanupJobs.vue';
import AdminEmailActivity from '@/modules/admin/components/AdminEmailActivity.vue';
import AdminEmailQuota from '@/modules/admin/components/AdminEmailQuota.vue';
import AdminServerMetrics from '@/modules/admin/components/AdminServerMetrics.vue';
import { useEmailStats } from '@/modules/admin/composables/useEmailStats';

const { activity: emailActivity, quota: emailQuota } = useEmailStats();
</script>

<template>
  <div class="flex flex-col gap-7">
    <div
      v-if="emailQuota"
      class="grid md:grid-cols-2 xl:grid-cols-3 px-4 gap-8"
    >
      <AdminEmailQuota :quota="emailQuota" />
    </div>

    <AdminEmailActivity v-if="emailActivity" :activity="emailActivity" />

    <AdminServerMetrics />

    <AdminCleanupJobs />
  </div>
</template>
