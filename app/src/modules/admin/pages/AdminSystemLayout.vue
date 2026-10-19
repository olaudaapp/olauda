<script setup lang="ts">
import { computed, markRaw } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { Cpu, DoorOpen, Eraser, Mail, Megaphone } from '@lucide/vue';
import AdminSectionFrame from '@/modules/admin/components/AdminSectionFrame.vue';
import { cleanupJobsQuery } from '@/modules/admin/utils/adminQueries';
import { countOverdueJobs } from '@/modules/admin/utils/cleanupJobs';
import type { AdminSectionGroup } from '@/modules/admin/types';

const { t } = useI18n();
// A failed load only leaves the count out.
const cleanupJobs = useQuery(cleanupJobsQuery());

const groups = computed<AdminSectionGroup[]>(() => [
  {
    id: 'monitoring',
    label: t('admin.system.monitoring'),
    sections: [
      {
        name: 'admin-server',
        label: t('admin.server.title'),
        icon: markRaw(Cpu),
      },
      {
        name: 'admin-email',
        label: t('admin.email.title'),
        icon: markRaw(Mail),
      },
      {
        name: 'admin-cleanup',
        label: t('admin.cleanup.title'),
        icon: markRaw(Eraser),
        count: countOverdueJobs(cleanupJobs.data.value ?? []),
        urgent: true,
      },
    ],
  },
  {
    id: 'controls',
    label: t('admin.system.controls'),
    sections: [
      {
        name: 'admin-access',
        label: t('admin.access.title'),
        icon: markRaw(DoorOpen),
      },
      {
        name: 'admin-announcements',
        label: t('admin.announcements.title'),
        icon: markRaw(Megaphone),
      },
    ],
  },
]);
</script>

<template>
  <AdminSectionFrame
    :label="t('admin.system.title')"
    :groups="groups"
    index-name="admin-system"
  >
    <RouterView />
  </AdminSectionFrame>
</template>
