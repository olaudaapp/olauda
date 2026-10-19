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
        label: t('admin.nav.server'),
        icon: markRaw(Cpu),
      },
      {
        name: 'admin-email',
        label: t('admin.nav.email'),
        icon: markRaw(Mail),
      },
      {
        name: 'admin-cleanup',
        label: t('admin.nav.cleanup'),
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
        label: t('admin.nav.access'),
        icon: markRaw(DoorOpen),
      },
      {
        name: 'admin-announcements',
        label: t('admin.nav.announcements'),
        icon: markRaw(Megaphone),
      },
    ],
  },
]);
</script>

<template>
  <AdminSectionFrame
    :label="t('admin.nav.system')"
    :groups="groups"
    index-name="admin-system"
  >
    <RouterView />
  </AdminSectionFrame>
</template>
