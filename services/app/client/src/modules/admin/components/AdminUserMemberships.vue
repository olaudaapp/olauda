<script setup lang="ts">
import type { AdminMembership, AdminUser } from '@/modules/admin/types';
import { formatDate } from '@/modules/admin/utils/format';
import AdminRoleSelect from './AdminRoleSelect.vue';
import AdminRows from './AdminRows.vue';

const props = defineProps<{
  user: Pick<AdminUser, 'id' | 'email'>;
  memberships: readonly AdminMembership[];
}>();

const COLUMNS = [{ label: 'Group' }, { label: 'Role' }, { label: 'Joined' }];

const holderOf = (membership: AdminMembership) => ({
  ...membership,
  userId: props.user.id,
  email: props.user.email,
});
</script>

<template>
  <p v-if="!memberships.length" class="type-secondary">In no group.</p>
  <AdminRows
    v-else
    :items="memberships"
    :item-key="({ groupId }) => groupId"
    :columns="COLUMNS"
    :to="
      ({ groupId }) => ({
        name: 'admin-group',
        params: { adminGroupId: groupId },
      })
    "
  >
    <template #name="{ item }">{{ item.groupName }}</template>
    <template #mark="{ item }">
      <span v-if="item.muted" class="ml-2 type-secondary">Muted</span>
    </template>
    <template #cells="{ item }">
      <td><AdminRoleSelect :holder="holderOf(item)" /></td>
      <td class="text-on-ghost-muted">{{ formatDate(item.joinedAt) }}</td>
    </template>
    <template #summary="{ item }"
      >Joined {{ formatDate(item.joinedAt) }}</template
    >
    <template #end="{ item }">
      <AdminRoleSelect :holder="holderOf(item)" />
    </template>
  </AdminRows>
</template>
