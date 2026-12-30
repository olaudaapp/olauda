<script setup lang="ts">
import { computed } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import AdminDirectory from '@/modules/admin/components/AdminDirectory.vue';
import AdminEmail from '@/modules/admin/components/AdminEmail.vue';
import AdminListToolbar from '@/modules/admin/components/AdminListToolbar.vue';
import AdminMark from '@/modules/admin/components/AdminMark.vue';
import AdminTime from '@/modules/admin/components/AdminTime.vue';
import { useAdminUsers } from '@/modules/admin/composables/useAdminUsers';
import type {
  AdminUser,
  DirectoryColumn,
  ListFilter,
  UserSort,
  UserStatusFilter,
} from '@/modules/admin/types';
import { formatDate, formatNumber, plural } from '@/modules/admin/utils/format';

const list = useAdminUsers();
const { params, setFilter, sorting, setSorting, searchInput, total, state } =
  list;

const STATUS_OPTIONS: { value: UserStatusFilter; label: string }[] = [
  { value: 'all', label: 'All users' },
  { value: 'active', label: 'Not banned' },
  { value: 'banned', label: 'Banned' },
  { value: 'superadmin', label: 'Superadmins' },
];
const SORTING_OPTIONS = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'lastActiveAt:desc', label: 'Last active first' },
  { value: 'lastActiveAt:asc', label: 'Longest inactive first' },
  { value: 'email:asc', label: 'Email, A to Z' },
  { value: 'email:desc', label: 'Email, Z to A' },
];

const filters = computed<ListFilter[]>(() => [
  {
    key: 'status',
    label: 'Status',
    value: params.value.status,
    options: STATUS_OPTIONS,
  },
]);

const COLUMNS: DirectoryColumn<UserSort>[] = [
  { label: 'Email', width: 16, sort: 'email' },
  { label: 'Name', width: 12 },
  { label: 'Groups', width: 4.5, numeric: true },
  { label: 'Registered', width: 7.5, sort: 'createdAt' },
  { label: 'Last Active', width: 8, sort: 'lastActiveAt' },
];

const userRoute = ({ id }: AdminUser): RouteLocationRaw => ({
  name: 'admin-user',
  params: { userId: id },
});
</script>

<template>
  <div>
    <AdminListToolbar
      id="admin-user-search"
      v-model:search="searchInput"
      placeholder="Email, name, or ID"
      :count="state === 'ready' ? plural(total, 'user') : undefined"
      :filters="filters"
      :sorting="sorting"
      :sorting-options="SORTING_OPTIONS"
      @change="setFilter"
      @sort="setSorting"
    />

    <AdminDirectory
      :list="list"
      :columns="COLUMNS"
      :route-of="userRoute"
      empty-text="No Users Found"
      error-text="Couldn’t load the users."
    >
      <template #name="{ item: user }"
        ><AdminEmail :email="user.email"
      /></template>
      <template #mark="{ item: user }">
        <AdminMark v-if="user.isSuperadmin">Superadmin</AdminMark>
        <AdminMark v-else-if="user.bannedAt" danger>Banned</AdminMark>
      </template>
      <template #summary="{ item: user }">
        {{ user.username }},
        {{ user.groupCount ? plural(user.groupCount, 'group') : 'no group' }},
        <template v-if="params.sort === 'createdAt'"
          >since {{ formatDate(user.createdAt) }}</template
        >
        <template v-else-if="user.lastActiveAt"
          >active <AdminTime :at="user.lastActiveAt"
        /></template>
        <template v-else>never active</template>
      </template>
      <template #cells="{ item: user }">
        <td class="truncate" :title="user.username">{{ user.username }}</td>
        <td data-numeric>{{ formatNumber(user.groupCount) }}</td>
        <td class="text-on-ghost-muted">{{ formatDate(user.createdAt) }}</td>
        <td class="text-on-ghost-muted">
          <AdminTime v-if="user.lastActiveAt" :at="user.lastActiveAt" />
          <template v-else>Never</template>
        </td>
      </template>
    </AdminDirectory>
  </div>
</template>
