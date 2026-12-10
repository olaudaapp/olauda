<script setup lang="ts">
import { computed, markRaw } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import {
  Cpu,
  Database,
  DoorOpen,
  Eraser,
  Mail,
  Megaphone,
  ShieldAlert,
  ShieldBan,
} from '@lucide/vue';
import AdminSectionFrame from '@/modules/admin/components/AdminSectionFrame.vue';
import { backgroundJobsQuery } from '@/modules/admin/utils/adminQueries';
import { countOverdueJobs } from '@/modules/admin/utils/backgroundJobs';
import type { AdminSectionGroup } from '@/modules/admin/types';

const { t } = useI18n();
// A failed load only leaves the count out.
const backgroundJobs = useQuery(backgroundJobsQuery());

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
        name: 'admin-background-jobs',
        label: t('admin.jobs.title'),
        icon: markRaw(Eraser),
        count: countOverdueJobs(backgroundJobs.data.value ?? []),
        urgent: true,
      },
      {
        name: 'admin-databases',
        label: t('admin.databases.title'),
        icon: markRaw(Database),
      },
      {
        name: 'admin-security',
        label: t('admin.security.title'),
        icon: markRaw(ShieldAlert),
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
        name: 'admin-network-blocks',
        label: t('admin.network_blocks.title'),
        icon: markRaw(ShieldBan),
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
