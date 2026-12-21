<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useNow } from '@vueuse/core';
import { UserRoundPlus } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { useInvite } from '@/modules/groups/composables/useInvite';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useInviteModal } from '@/modules/groups/stores/useInviteModal';
import { useToast } from '@/common/composables/useToast';
import { inviteStatus, inviteStatuses } from '@/modules/groups/utils/invites';
import { useGroupInvites } from '@/modules/groups/composables/useGroupInvites';
import GroupSettingsMembersInvite from './GroupSettingsMembersInvite.vue';

const {
  invites,
  loadingInvites,
  invitesLoadFailed,
  loadInvites,
  revokeInvite,
  revokingId,
} = useGroupInvites();
const { t } = useI18n();
const { checkPermission } = useGroups();
const { createInvite } = useInvite();
const groupId = useGroupPageId();
const inviteModal = useInviteModal();
const toast = useToast();

const creating = ref(false);
const now = useNow({ interval: 60_000 });
const status = ref('all');
const rows = computed(() =>
  invites.value.map((invite) => ({
    invite,
    status: inviteStatus(invite, now.value),
  })),
);
const options = computed(() => [
  {
    value: 'all',
    label: t('groups.invites.all'),
    hint: String(rows.value.length),
  },
  ...inviteStatuses.map((value) => ({
    value,
    label: t(`groups.invites.status.${value}`),
    hint: String(rows.value.filter((row) => row.status === value).length),
  })),
]);
const filtered = computed(() =>
  rows.value.filter(
    (row) => status.value === 'all' || row.status === status.value,
  ),
);
const PAGE_SIZE = 20;
const limit = ref(PAGE_SIZE);
watch(status, () => (limit.value = PAGE_SIZE));

async function inviteMember() {
  creating.value = true;
  try {
    const res = await createInvite(groupId);
    if (res.ok) {
      status.value = 'all';
      inviteModal.open({ groupId, token: res.token });
    } else {
      toast.error(res.error);
    }
  } finally {
    creating.value = false;
  }
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-200 flex-1 flex-col">
    <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
      <BaseSelect
        v-if="invites.length"
        v-model="status"
        :options="options"
        :name="t('groups.invites.status_filter')"
        :title="t('groups.invites.status_filter')"
        class="min-w-0 grow sm:grow-0 sm:w-52"
        classes="w-full!"
      />
      <BaseButton
        v-if="checkPermission('invite_members')"
        variant="action"
        :loading="creating"
        :icon="UserRoundPlus"
        class="max-sm:w-full!"
        @click="inviteMember"
      >
        {{ t('groups.actions.new_invite_link') }}
      </BaseButton>
    </div>

    <div v-if="loadingInvites" class="flex justify-center p-8">
      <BaseSpinner />
    </div>
    <BaseLoadError v-else-if="invitesLoadFailed" @retry="loadInvites">
      {{ t('groups.errors.load_invites') }}
    </BaseLoadError>
    <BaseEmptyState
      v-else-if="!filtered.length"
      class="flex-1"
      :icon="UserRoundPlus"
    >
      {{ t('groups.invites.empty') }}
    </BaseEmptyState>
    <ul v-else>
      <li
        v-for="({ invite, status: state }, index) in filtered.slice(0, limit)"
        :key="invite.id"
      >
        <div v-if="index" class="separator"></div>
        <GroupSettingsMembersInvite
          :invite="invite"
          :status="state"
          :revoking="revokingId === invite.id"
          @revoke="revokeInvite(invite.id)"
        />
      </li>
    </ul>
    <BaseButton
      v-if="filtered.length > limit"
      class="mx-auto mt-4"
      surface
      @click="limit += PAGE_SIZE"
    >
      {{ t('common.actions.load_more') }}
    </BaseButton>
  </div>
</template>
