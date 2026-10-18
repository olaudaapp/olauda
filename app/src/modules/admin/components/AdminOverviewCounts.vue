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
  apiErrorMessage(error, t('admin.overview.errors.load')),
);

const tiles = computed(() => {
  const stats = query.data.value;
  if (!stats) return [];
  return [
    {
      key: 'users',
      to: { name: 'admin-users' },
      value: stats.userCount,
      increase: stats.newUsersThisWeek,
    },
    {
      key: 'groups',
      to: { name: 'admin-groups' },
      value: stats.groupCount,
      increase: stats.newGroupsThisWeek,
    },
  ];
});
</script>

<template>
  <div v-if="tiles.length" class="grid grid-cols-2 gap-4">
    <AdminOverviewTile
      v-for="tile in tiles"
      :key="tile.key"
      :label="t(`admin.overview.stats.${tile.key}`)"
      :to="tile.to"
    >
      <AdminStatTrend :value="tile.value" :increase="tile.increase" />
    </AdminOverviewTile>
  </div>
</template>
