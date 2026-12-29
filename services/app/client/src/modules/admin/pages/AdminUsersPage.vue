<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';
import AdminDirectoryTable from '@/modules/admin/components/AdminDirectoryTable.vue';
import AdminListToolbar from '@/modules/admin/components/AdminListToolbar.vue';
import { useAdminFormat } from '@/modules/admin/composables/useAdminFormat';
import {
  useAdminUsers,
  USER_STATUS_FILTERS,
} from '@/modules/admin/composables/useAdminUsers';
import type {
  AdminUser,
  DirectoryColumn,
  UserSort,
  UserStatusFilter,
} from '@/modules/admin/types';

const list = useAdminUsers();
const { params, setParams, searchInput, total } = list;
const { fmtDate } = useAdminFormat();
const { t, n } = useI18n();

const statusOptions = computed(() =>
  USER_STATUS_FILTERS.map((status) => ({
    value: status,
    label: t(`admin.users.filters.${status}`),
  })),
);

const columns = computed<DirectoryColumn<UserSort>[]>(() => [
  { label: t('admin.users.columns.email'), width: 18, sort: 'email' },
  { label: t('admin.users.columns.username'), width: 12 },
  { label: t('admin.users.columns.status'), width: 8 },
  { label: t('admin.users.columns.registered'), width: 9, sort: 'createdAt' },
  {
    label: t('admin.users.columns.last_login'),
    width: 11,
    sort: 'lastLoginAt',
  },
]);

const userRoute = (user: AdminUser): RouteLocationRaw => ({
  name: 'admin-user',
  params: { userId: user.id },
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <AdminListToolbar
      id="admin-user-search"
      v-model:search="searchInput"
      :placeholder="t('admin.users.search')"
    >
      <div class="sm:w-48">
        <BaseSelect
          :model-value="params.status"
          :options="statusOptions"
          :title="t('admin.users.columns.status')"
          @update:model-value="
            (status) => setParams({ status: status as UserStatusFilter })
          "
        />
      </div>
    </AdminListToolbar>

    <AdminDirectoryTable
      :list="list"
      :columns="columns"
      :route-of="userRoute"
      :is-muted="(user) => user.isBanned"
      :count="t('admin.users.count', { count: n(total) }, total)"
      :empty-text="t('admin.users.empty')"
      :error-text="t('admin.users.errors.load')"
    >
      <template #row="{ item: user }">
        <td class="truncate" :title="user.email">
          <RouterLink :to="userRoute(user)" class="group-hover:underline">{{
            user.email
          }}</RouterLink>
        </td>
        <td class="truncate">{{ user.username }}</td>
        <td class="whitespace-nowrap">
          <span v-if="user.isSuperadmin" class="badge text-accent">{{
            t('admin.users.status.admin')
          }}</span>
          <span v-else-if="user.isBanned" class="badge text-danger">{{
            t('admin.users.status.banned')
          }}</span>
          <span v-else class="badge text-success">{{
            t('admin.users.status.active')
          }}</span>
        </td>
        <td class="cell-date">{{ fmtDate(user.createdAt) }}</td>
        <td class="cell-date">
          {{ user.lastLoginAt ? fmtDate(user.lastLoginAt) : '—' }}
        </td>
      </template>
    </AdminDirectoryTable>
  </div>
</template>

<style scoped>
.cell-date {
  font-size: var(--text-sm);
  color: var(--color-on-ghost-muted);
  white-space: nowrap;
}

.badge {
  font-size: var(--text-xs);
  font-weight: 600;
  margin-right: 12px;
}
</style>
