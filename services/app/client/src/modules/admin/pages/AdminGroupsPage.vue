<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';
import AdminDirectoryTable from '@/modules/admin/components/AdminDirectoryTable.vue';
import AdminListToolbar from '@/modules/admin/components/AdminListToolbar.vue';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import {
  GROUP_TYPE_FILTERS,
  useAdminGroups,
} from '@/modules/admin/composables/useAdminGroups';
import type {
  AdminGroup,
  DirectoryColumn,
  GroupSort,
  GroupTypeFilter,
} from '@/modules/admin/types';

const list = useAdminGroups();
const { params, setParams, searchInput, total } = list;
const { fmtDate } = useAdminFormat();
const { t, n } = useI18n();

const typeOptions = computed(() =>
  GROUP_TYPE_FILTERS.map((type) => ({
    value: type,
    label: t(`admin.groups.filters.${type}`),
  })),
);

const columns = computed<DirectoryColumn<GroupSort>[]>(() => [
  { label: t('admin.groups.columns.name'), width: 18, sort: 'name' },
  { label: t('admin.groups.columns.type'), width: 8 },
  { label: t('admin.groups.columns.owner'), width: 16 },
  { label: t('admin.groups.columns.members'), width: 8, sort: 'memberCount' },
  { label: t('admin.groups.columns.tasks'), width: 8, sort: 'itemCount' },
  { label: t('admin.groups.columns.created'), width: 8, sort: 'createdAt' },
]);

const groupRoute = (group: AdminGroup): RouteLocationRaw => ({
  name: 'admin-group',
  params: { adminGroupId: group.id },
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <AdminListToolbar
      id="admin-group-search"
      v-model:search="searchInput"
      :placeholder="t('admin.groups.search')"
    >
      <div class="sm:w-48">
        <BaseSelect
          :model-value="params.type"
          :options="typeOptions"
          :title="t('admin.groups.columns.type')"
          @update:model-value="
            (type) => setParams({ type: type as GroupTypeFilter })
          "
        />
      </div>
    </AdminListToolbar>

    <AdminDirectoryTable
      :list="list"
      :columns="columns"
      :route-of="groupRoute"
      :is-muted="(group) => !!group.bannedAt"
      :count="t('admin.groups.count', { count: n(total) }, total)"
      :empty-text="t('admin.groups.empty')"
      :error-text="t('admin.groups.errors.load')"
    >
      <template #row="{ item: group }">
        <td>
          <div class="flex items-center gap-2 min-w-0">
            <BaseAvatar
              :name="group.name"
              :picture="group.avatarUrl"
              :size="6"
            />
            <RouterLink
              :to="groupRoute(group)"
              class="truncate group-hover:underline"
              :title="group.name"
              >{{ group.name }}</RouterLink
            >
            <span
              v-if="group.bannedAt"
              class="shrink-0 text-xs font-semibold text-danger"
              >{{ t('admin.groups.status.banned') }}</span
            >
          </div>
        </td>
        <td class="whitespace-nowrap">
          {{ t(`admin.groups.filters.${group.groupType}`) }}
        </td>
        <td class="truncate" :title="group.ownerEmail">
          <RouterLink
            :to="{ name: 'admin-user', params: { userId: group.ownerId } }"
            class="hover:underline"
            >{{ group.ownerEmail }}</RouterLink
          >
        </td>
        <td class="tabular-nums">{{ group.memberCount }}</td>
        <td class="tabular-nums">{{ group.itemCount }}</td>
        <td class="whitespace-nowrap type-secondary">
          {{ fmtDate(group.createdAt) }}
        </td>
      </template>
    </AdminDirectoryTable>
  </div>
</template>
