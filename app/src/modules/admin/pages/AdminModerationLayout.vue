<script setup lang="ts">
import { computed, markRaw } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { Ban, Flag, ScrollText } from '@lucide/vue';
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
        label: t('admin.nav.reports'),
        icon: markRaw(Flag),
        count: stats.data.value?.reportCount,
      },
      {
        name: 'admin-bans',
        label: t('admin.nav.bans'),
        icon: markRaw(Ban),
      },
      {
        name: 'admin-log',
        label: t('admin.nav.log'),
        icon: markRaw(ScrollText),
      },
    ],
  },
]);
</script>

<template>
  <AdminSectionFrame
    :label="t('admin.nav.moderation')"
    :groups="groups"
    index-name="admin-moderation"
  >
    <RouterView v-slot="{ Component }">
      <!-- The lists keep their place behind an account or group opened from them. -->
      <KeepAlive :include="['AdminBansPage', 'AdminLogPage']">
        <component :is="Component" v-if="Component" />
      </KeepAlive>
    </RouterView>
  </AdminSectionFrame>
</template>
