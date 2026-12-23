<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuery } from '@tanstack/vue-query';
import { apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { adminStatsQuery } from '@/modules/admin/utils/adminQueries';
import AdminOverviewTile from './AdminOverviewTile.vue';
import AdminStatTrend from './AdminStatTrend.vue';

const { t } = useI18n();
const query = useQuery(adminStatsQuery());

useLoadErrorToast(query, (error) =>
  apiErrorMessage(error, t('admin.errors.load_stats')),
);

// The tiles are there before their numbers, so nothing below them moves.
const tiles = computed(() => {
  const stats = query.data.value;
  return [
    {
      key: 'users',
      to: { name: 'admin-users' },
      trend: stats && {
        value: stats.userCount,
        increase: stats.newUsersThisWeek,
      },
    },
    {
      key: 'groups',
      to: { name: 'admin-groups' },
      trend: stats && {
        value: stats.groupCount,
        increase: stats.newGroupsThisWeek,
      },
    },
  ];
});
</script>

<template>
  <div class="grid grid-cols-2 gap-4">
    <AdminOverviewTile
      v-for="tile in tiles"
      :key="tile.key"
      :label="t(`admin.overview.stats.${tile.key}`)"
      :to="tile.to"
    >
      <AdminStatTrend v-if="tile.trend" v-bind="tile.trend" />
      <span v-else class="text-3xl font-bold leading-none text-on-ghost-muted"
        >–</span
      >
    </AdminOverviewTile>
  </div>
</template>
