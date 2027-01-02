<script setup lang="ts">
import { computed, useTemplateRef, watchEffect } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import { DeleteIcon, SignOutIcon, TwoFactorOffIcon } from '@/common/icons';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import AdminActionsMenu, {
  type AdminAction,
} from '@/modules/admin/components/AdminActionsMenu.vue';
import AdminDetailFrame from '@/modules/admin/components/AdminDetailFrame.vue';
import AdminDetailHeader from '@/modules/admin/components/AdminDetailHeader.vue';
import AdminLoad from '@/modules/admin/components/AdminLoad.vue';
import AdminRecentEvents from '@/modules/admin/components/AdminRecentEvents.vue';
import AdminUserFacts from '@/modules/admin/components/AdminUserFacts.vue';
import AdminUserMemberships from '@/modules/admin/components/AdminUserMemberships.vue';
import AdminUserSessions from '@/modules/admin/components/AdminUserSessions.vue';
import { useAdminUserActions } from '@/modules/admin/composables/useAdminUserActions';
import {
  adminUserMembershipsQuery,
  adminUserQuery,
  adminUserSessionsQuery,
} from '@/modules/admin/utils/adminQueries';

const props = defineProps<{
  userId: string;
}>();

const userStore = useUserStore();
const query = useQuery(computed(() => adminUserQuery(props.userId)));
const memberships = useQuery(
  computed(() => adminUserMembershipsQuery(props.userId)),
);
const sessions = useQuery(computed(() => adminUserSessionsQuery(props.userId)));

const user = computed(() => query.data.value ?? null);
const { pendingAction, perform, endSession, endingSessionId } =
  useAdminUserActions(user);

const frame = useTemplateRef('frame');

const mark = computed(() => {
  if (user.value?.isSuperadmin) return { text: 'Superadmin', danger: false };
  return user.value?.bannedAt ? { text: 'Banned', danger: true } : undefined;
});

const ownedGroupCount = computed(
  () =>
    memberships.data.value?.filter(({ role }) => role === 'owner').length ?? 0,
);

const actions = computed<AdminAction[]>(() => {
  const target = user.value;
  if (!target) return [];

  // Superadmins turn their own second factor off in their settings, where
  // they have to confirm who they are.
  const canResetMfa =
    target.signIn?.mfaEnabled && target.id !== userStore.user?.id;
  return [
    ...(canResetMfa
      ? [
          {
            label: 'Reset Two-Factor',
            icon: TwoFactorOffIcon,
            run: () => perform('reset_mfa'),
          },
        ]
      : []),
    // Superadmins can't be banned, deleted, or signed out by each other.
    ...(target.isSuperadmin
      ? []
      : [
          {
            label: 'Sign Out Everywhere',
            icon: SignOutIcon,
            blockedBy:
              sessions.data.value?.length === 0 ? 'No device' : undefined,
            run: () => perform('sign_out'),
          },
          {
            label: 'Delete User',
            icon: DeleteIcon,
            danger: true,
            blockedBy: ownedGroupCount.value ? 'Owns a group' : undefined,
            run: async () => {
              if (await perform('delete')) frame.value?.leave();
            },
          },
        ]),
  ];
});

watchEffect(() => {
  if (user.value) document.title = `${user.value.username} | Olauda`;
});
</script>

<template>
  <AdminDetailFrame
    ref="frame"
    v-slot="{ item: shown }"
    :query="query"
    :list="{ label: 'Users', to: { name: 'admin-users' } }"
    not-found="This User Doesn’t Exist Anymore"
    error="Couldn’t load the user."
  >
    <AdminDetailHeader
      :id="shown.id"
      :name="shown.username"
      :picture="shown.avatarUrl"
      person
      :mark="mark"
    >
      <a :href="`mailto:${shown.email}`" class="hover:underline">{{
        shown.email
      }}</a>
      <template v-if="actions.length" #actions>
        <BaseButton
          v-if="!shown.isSuperadmin"
          :variant="shown.bannedAt ? 'ghost' : 'danger'"
          :surface="!!shown.bannedAt"
          :loading="pendingAction === 'ban' || pendingAction === 'unban'"
          :disabled="pendingAction !== null"
          @click="perform(shown.bannedAt ? 'unban' : 'ban')"
        >
          {{ shown.bannedAt ? 'Unban' : 'Ban' }}
        </BaseButton>
        <AdminActionsMenu
          :actions="actions"
          :loading="
            pendingAction === 'delete' ||
            pendingAction === 'reset_mfa' ||
            pendingAction === 'sign_out'
          "
        />
      </template>
    </AdminDetailHeader>

    <AdminUserFacts :user="shown" />

    <BaseSection title="Groups">
      <AdminLoad
        v-slot="{ data }"
        :query="memberships"
        error="Couldn’t load the user’s groups."
      >
        <AdminUserMemberships :user="shown" :memberships="data" />
      </AdminLoad>
    </BaseSection>

    <BaseSection title="Signed-In Devices">
      <AdminLoad
        v-slot="{ data }"
        :query="sessions"
        error="Couldn’t load the signed-in devices."
      >
        <AdminUserSessions
          :sessions="data"
          :can-sign-out="!shown.isSuperadmin"
          :signing-out-id="endingSessionId"
          @sign-out="endSession"
        />
      </AdminLoad>
    </BaseSection>

    <AdminRecentEvents
      title="Latest Events"
      :filter="{ userId: shown.id }"
      empty="Nothing was logged about this account in the last 90 days."
    />
  </AdminDetailFrame>
</template>
