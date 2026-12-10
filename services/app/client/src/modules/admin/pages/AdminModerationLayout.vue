<script setup lang="ts">
import { computed, markRaw } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { Flag, ScanEye } from '@lucide/vue';
import AdminSectionFrame from '@/modules/admin/components/AdminSectionFrame.vue';
import { adminStatsQuery } from '@/modules/admin/utils/adminQueries';
import type { AdminSectionGroup } from '@/modules/admin/types';

const { t } = useI18n();
// A failed load only leaves the count out.
const stats = useQuery(adminStatsQuery());

const groups = computed<AdminSectionGroup[]>(() => [
  {
    id: 'moderation',
    sections: [
      {
        name: 'admin-reports',
        label: t('admin.reports.title'),
        icon: markRaw(Flag),
        count: stats.data.value?.reportCount,
      },
      {
        name: 'admin-media-review',
        label: t('admin.media_review.title'),
        icon: markRaw(ScanEye),
        count: stats.data.value?.mediaReviewCount,
      },
    ],
  },
]);
</script>

<template>
  <AdminSectionFrame
    :label="t('admin.moderation.title')"
    :groups="groups"
    index-name="admin-moderation"
  >
    <RouterView />
  </AdminSectionFrame>
</template>
