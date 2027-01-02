<script setup lang="ts">
import { computed, useTemplateRef, watchEffect } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { DeleteIcon, InviteIcon } from '@/common/icons';
import AdminActionsMenu, {
  type AdminAction,
} from '@/modules/admin/components/AdminActionsMenu.vue';
import AdminDetailFrame from '@/modules/admin/components/AdminDetailFrame.vue';
import AdminDetailHeader from '@/modules/admin/components/AdminDetailHeader.vue';
import AdminEmail from '@/modules/admin/components/AdminEmail.vue';
import AdminFacts from '@/modules/admin/components/AdminFacts.vue';
import AdminGroupMembers from '@/modules/admin/components/AdminGroupMembers.vue';
import AdminLink from '@/modules/admin/components/AdminLink.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminRecentEvents from '@/modules/admin/components/AdminRecentEvents.vue';
import { useAdminGroupActions } from '@/modules/admin/composables/useAdminGroupActions';
import {
  adminGroupMembersQuery,
  adminGroupQuery,
} from '@/modules/admin/utils/adminQueries';
import {
  formatDate,
  formatDateTime,
  formatNumber,
} from '@/modules/admin/utils/format';
import { GROUP_TYPE_LABELS } from '@/modules/admin/utils/groups';
import GroupDeleteModal from '@/modules/groups/components/GroupDeleteModal.vue';

const props = defineProps<{
  groupId: string;
}>();

const query = useQuery(computed(() => adminGroupQuery(props.groupId)));
const members = useQuery(computed(() => adminGroupMembersQuery(props.groupId)));

const group = computed(() => query.data.value ?? null);
const {
  pendingAction,
  invite,
  toggleBan,
  deleteModalOpen,
  requestDelete,
  cancelDelete,
  confirmDelete,
} = useAdminGroupActions(group);

const frame = useTemplateRef('frame');

const actions: AdminAction[] = [
  { label: 'Invite Someone', icon: InviteIcon, run: invite },
  { label: 'Delete Group', icon: DeleteIcon, danger: true, run: requestDelete },
];

async function onConfirmDelete() {
  if (await confirmDelete()) frame.value?.leave();
}

watchEffect(() => {
  if (group.value) document.title = `${group.value.name} | Olauda`;
});
</script>

<template>
  <AdminDetailFrame
    ref="frame"
    v-slot="{ item: shown }"
    :query="query"
    :list="{ label: 'Groups', to: { name: 'admin-groups' } }"
    not-found="This Group Doesn’t Exist Anymore"
    error="Couldn’t load the group."
  >
    <AdminDetailHeader
      :id="shown.id"
      :name="shown.name"
      :picture="shown.avatarUrl"
      :mark="shown.bannedAt ? { text: 'Banned', danger: true } : undefined"
    >
      Owned by
      <AdminLink :to="{ name: 'admin-user', params: { userId: shown.ownerId } }"
        ><AdminEmail :email="shown.ownerEmail"
      /></AdminLink>
      <template #actions>
        <BaseButton
          surface
          @click="
            $router.push({ name: 'group-home', params: { groupId: shown.id } })
          "
        >
          Open Group
        </BaseButton>
        <BaseButton
          :variant="shown.bannedAt ? 'ghost' : 'danger'"
          :surface="!!shown.bannedAt"
          :loading="pendingAction === 'ban' || pendingAction === 'unban'"
          :disabled="pendingAction !== null"
          @click="toggleBan"
        >
          {{ shown.bannedAt ? 'Unban' : 'Ban' }}
        </BaseButton>
        <AdminActionsMenu
          :actions="actions"
          :loading="pendingAction === 'delete'"
        />
      </template>
    </AdminDetailHeader>

    <AdminFacts>
      <BaseFact v-if="shown.bannedAt" label="Banned Since">
        <span class="text-danger">{{ formatDateTime(shown.bannedAt) }}</span>
      </BaseFact>
      <BaseFact label="Type">{{ GROUP_TYPE_LABELS[shown.groupType] }}</BaseFact>
      <BaseFact label="Created">{{ formatDate(shown.createdAt) }}</BaseFact>
      <BaseFact label="Members">{{ formatNumber(shown.memberCount) }}</BaseFact>
      <BaseFact label="Tasks">{{ formatNumber(shown.itemCount) }}</BaseFact>
      <BaseFact label="Notes">{{ formatNumber(shown.noteCount) }}</BaseFact>
    </AdminFacts>

    <BaseSection title="Members">
      <AdminLoad
        v-slot="{ data }"
        :query="members"
        error="Couldn’t load the members."
      >
        <AdminGroupMembers :group="shown" :members="data" />
      </AdminLoad>
    </BaseSection>

    <AdminRecentEvents
      title="Latest Events"
      :filter="{ groupId: shown.id }"
      empty="Nothing about its members and settings in the last 90 days."
    />
  </AdminDetailFrame>

  <GroupDeleteModal
    :open="deleteModalOpen"
    :group-name="group?.name ?? ''"
    :member-count="group?.memberCount"
    :item-count="group?.itemCount"
    :loading="pendingAction === 'delete'"
    @cancel="cancelDelete"
    @confirm="onConfirmDelete"
  />
</template>
