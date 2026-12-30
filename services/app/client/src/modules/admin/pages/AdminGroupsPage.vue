<script setup lang="ts">
import { computed } from 'vue';
import type { RouteLocationRaw } from 'vue-router';
import {
  useIsMobileViewport,
  useIsWideViewport,
} from '@/common/composables/useViewport';
import AdminDirectory from '@/modules/admin/components/AdminDirectory.vue';
import AdminListToolbar from '@/modules/admin/components/AdminListToolbar.vue';
import AdminMark from '@/modules/admin/components/AdminMark.vue';
import { useAdminGroups } from '@/modules/admin/composables/useAdminGroups';
import type {
  AdminGroup,
  DirectoryColumn,
  GroupSort,
  GroupStatusFilter,
  GroupTypeFilter,
  ListFilter,
} from '@/modules/admin/types';
import { formatDate, formatNumber, plural } from '@/modules/admin/utils/format';
import { GROUP_TYPE_LABELS } from '@/modules/admin/utils/groups';

const list = useAdminGroups();
const { params, setFilter, sorting, setSorting, searchInput, total, state } =
  list;
const isMobile = useIsMobileViewport();
/** A tablet has no room for the type, which its filter tells as well. */
const showsType = useIsWideViewport();

const TYPE_OPTIONS: { value: GroupTypeFilter; label: string }[] = [
  { value: 'all', label: 'All types' },
  { value: 'regular', label: GROUP_TYPE_LABELS.regular },
  { value: 'abitur', label: GROUP_TYPE_LABELS.abitur },
];
const STATUS_OPTIONS: { value: GroupStatusFilter; label: string }[] = [
  { value: 'all', label: 'All groups' },
  { value: 'active', label: 'Not banned' },
  { value: 'banned', label: 'Banned' },
];
const SORTING_OPTIONS = [
  { value: 'createdAt:desc', label: 'Newest first' },
  { value: 'createdAt:asc', label: 'Oldest first' },
  { value: 'memberCount:desc', label: 'Most members first' },
  { value: 'memberCount:asc', label: 'Fewest members first' },
  { value: 'itemCount:desc', label: 'Most tasks first' },
  { value: 'itemCount:asc', label: 'Fewest tasks first' },
  { value: 'name:asc', label: 'Name, A to Z' },
  { value: 'name:desc', label: 'Name, Z to A' },
];

const filters = computed<ListFilter[]>(() => [
  {
    key: 'type',
    label: 'Type',
    value: params.value.type,
    options: TYPE_OPTIONS,
  },
  {
    key: 'status',
    label: 'Status',
    value: params.value.status,
    options: STATUS_OPTIONS,
  },
]);

const columns = computed<DirectoryColumn<GroupSort>[]>(() => [
  { label: 'Name', width: 14, sort: 'name' },
  ...(showsType.value ? [{ label: 'Type', width: 5.5 }] : []),
  { label: 'Owner', width: 12.5 },
  { label: 'Members', width: 5.5, sort: 'memberCount', numeric: true },
  { label: 'Tasks', width: 4.5, sort: 'itemCount', numeric: true },
  { label: 'Notes', width: 4.5, numeric: true },
  { label: 'Created', width: 7, sort: 'createdAt' },
]);

const groupRoute = ({ id }: AdminGroup): RouteLocationRaw => ({
  name: 'admin-group',
  params: { adminGroupId: id },
});
</script>

<template>
  <div>
    <AdminListToolbar
      id="admin-group-search"
      v-model:search="searchInput"
      placeholder="Name, owner, or ID"
      :count="state === 'ready' ? plural(total, 'group') : undefined"
      :filters="filters"
      :sorting="sorting"
      :sorting-options="SORTING_OPTIONS"
      @change="setFilter"
      @sort="setSorting"
    />

    <AdminDirectory
      :list="list"
      :columns="columns"
      :route-of="groupRoute"
      empty-text="No Groups Found"
      error-text="Couldn’t load the groups."
    >
      <template #icon="{ item: group }">
        <BaseAvatar
          :name="group.name"
          :picture="group.avatarUrl"
          :size="isMobile ? 10 : 6"
          class="shrink-0"
          aria-hidden="true"
        />
      </template>
      <template #name="{ item: group }">{{ group.name }}</template>
      <template #mark="{ item: group }">
        <AdminMark v-if="group.bannedAt" danger>Banned</AdminMark>
      </template>
      <template #summary="{ item: group }">
        {{ plural(group.memberCount, 'member') }},
        <!-- What was searched for may be its owner. -->
        <template v-if="params.search"
          >owned by {{ group.ownerEmail }}</template
        >
        <template v-else-if="params.sort === 'createdAt'"
          >created {{ formatDate(group.createdAt) }}</template
        >
        <template v-else>{{ plural(group.itemCount, 'task') }}</template>
      </template>
      <template #cells="{ item: group }">
        <td v-if="showsType" class="text-on-ghost-muted">
          {{ GROUP_TYPE_LABELS[group.groupType] }}
        </td>
        <td class="truncate" :title="group.ownerEmail">
          <RouterLink
            :to="{ name: 'admin-user', params: { userId: group.ownerId } }"
            class="hover:underline"
            >{{ group.ownerEmail }}</RouterLink
          >
        </td>
        <td data-numeric>{{ formatNumber(group.memberCount) }}</td>
        <td data-numeric>{{ formatNumber(group.itemCount) }}</td>
        <td data-numeric>{{ formatNumber(group.noteCount) }}</td>
        <td class="text-on-ghost-muted">{{ formatDate(group.createdAt) }}</td>
      </template>
    </AdminDirectory>
  </div>
</template>
