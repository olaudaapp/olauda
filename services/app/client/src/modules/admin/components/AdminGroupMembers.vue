<script setup lang="ts">
import { computed, ref } from 'vue';
import type { AdminGroup, AdminMember } from '@/modules/admin/types';
import { formatDate } from '@/modules/admin/utils/format';
import AdminEmail from './AdminEmail.vue';
import AdminMark from './AdminMark.vue';
import AdminRoleSelect from './AdminRoleSelect.vue';
import AdminRows from './AdminRows.vue';
import AdminTime from './AdminTime.vue';

const props = defineProps<{
  group: Pick<AdminGroup, 'id' | 'name'>;
  members: readonly AdminMember[];
}>();

const COLUMNS = [
  { label: 'Email' },
  { label: 'Name' },
  { label: 'Role' },
  { label: 'Joined' },
  { label: 'Last Active' },
];

/** Those with a role, who come first, and as many members as fit a screen. */
const SHOWN_AT_FIRST = 10;

const showsAll = ref(false);
const shown = computed(() =>
  showsAll.value ? props.members : props.members.slice(0, SHOWN_AT_FIRST),
);

const holderOf = (member: AdminMember) => ({
  ...member,
  groupId: props.group.id,
  groupName: props.group.name,
});
</script>

<template>
  <AdminRows
    :items="shown"
    :item-key="({ userId }) => userId"
    :columns="COLUMNS"
    wide
    :to="({ userId }) => ({ name: 'admin-user', params: { userId } })"
  >
    <template #name="{ item }"><AdminEmail :email="item.email" /></template>
    <template #mark="{ item }">
      <AdminMark v-if="item.bannedAt" danger>Banned</AdminMark>
    </template>
    <template #cells="{ item }">
      <td class="max-w-64! truncate" :title="item.username">
        {{ item.username }}
        <span v-if="item.muted" class="ml-2 text-on-ghost-muted">Muted</span>
      </td>
      <td><AdminRoleSelect :holder="holderOf(item)" /></td>
      <td class="text-on-ghost-muted">{{ formatDate(item.joinedAt) }}</td>
      <td class="text-on-ghost-muted">
        <AdminTime v-if="item.lastActiveAt" :at="item.lastActiveAt" />
        <template v-else>Never</template>
      </td>
    </template>
    <template #summary="{ item }">
      {{ item.username }},
      <template v-if="item.muted">muted, </template>
      <template v-if="item.lastActiveAt"
        >active <AdminTime :at="item.lastActiveAt"
      /></template>
      <template v-else>never active</template>
    </template>
    <template #end="{ item }">
      <AdminRoleSelect :holder="holderOf(item)" />
    </template>
  </AdminRows>
  <BaseButton
    v-if="shown.length < members.length"
    surface
    class="max-md:w-full"
    @click="showsAll = true"
  >
    Show All {{ members.length }} Members
  </BaseButton>
</template>
