<script setup lang="ts">
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useInvite } from '@/modules/groups/composables/useInvite';
import { useInvitePreview } from '@/modules/groups/composables/useInvitePreview';
import { useSession } from '@/modules/auth/composables/useSession';
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { haptic } from '@/common/utils/haptics';
import { apiErrorMessage } from '@/api/errors';
import {
  clearPendingInvite,
  inviteRoute,
  savePendingInvite,
} from '@/modules/groups/utils/invites';
import { saveLoginReturn } from '@/modules/auth/utils/loginReturn';
import GroupJoinPanel from '@/modules/groups/components/GroupJoinPanel.vue';

const props = defineProps<{ token: string }>();
const { acceptInvite } = useInvite();
const { homeRoute } = useGroups();
const { isLoggedIn } = useSession();

const { t } = useI18n();
const router = useRouter();

const toast = useToast();

const query = useInvitePreview(() => props.token);
const { data: invite, isPending: loading, refetch } = query;
useLoadErrorToast(query, (error) =>
  apiErrorMessage(error, t('groups.errors.load_invite')),
);

const joining = ref(false);

const isInvalid = computed(() => invite.value === null);
/** The load failed with nothing to show; the button tries again. */
const isUnloaded = computed(() => !loading.value && invite.value === undefined);

watch(
  invite,
  async (current) => {
    // A link for several people still opens once the user joined with it, and
    // its live update must not greet them as someone who had been a member.
    if (joining.value) return;

    if (current === null) {
      clearPendingInvite();
    } else if (current?.alreadyMember && current.groupId) {
      clearPendingInvite();
      await openExistingGroup(current.groupId);
    }
  },
  { immediate: true },
);

const memberCountLabel = computed(() =>
  t('groups.members.count', invite.value?.memberCount ?? 0),
);

async function handleJoin() {
  if (joining.value) return;

  joining.value = true;
  try {
    const res = await acceptInvite(props.token);
    if (!res.ok) {
      if (res.error) toast.error(res.error);
    } else if (res.alreadyMember) {
      await openExistingGroup(res.groupId);
    } else {
      haptic('success');
      clearPendingInvite();
      // The router sends a member who still has courses to pick to the setup.
      await router.push({
        name: 'group-home',
        params: { groupId: res.groupId },
      });
    }
  } finally {
    joining.value = false;
  }
}

async function openExistingGroup(groupId: string) {
  toast(t('groups.notices.already_member'));
  await router.replace({ name: 'group-home', params: { groupId } });
}

// The token is only persisted once the visitor chooses to sign in or sign up,
// so merely viewing a link never leaves it behind on a shared device. Passing
// the invite as `returnTo` as well lets the server bring the visitor back to
// this page even if localStorage does not survive the sign-in. Signed-out
// visitors rarely have an account yet, so the button leads to registration,
// which links to sign-in for those who do.
function continueWithAuth() {
  savePendingInvite(props.token);
  saveLoginReturn(router.resolve(inviteRoute(props.token)).fullPath);
  void router.push({ name: 'register' });
}

function goHome() {
  void router.push(homeRoute.value);
}

const submitAction = computed(() => {
  if (isInvalid.value) return goHome;
  if (isUnloaded.value) return () => void refetch();
  if (!invite.value) return undefined;
  return isLoggedIn.value ? handleJoin : continueWithAuth;
});

const submitLabel = computed(() => {
  if (isInvalid.value) return t('groups.actions.go_to_groups');
  if (isUnloaded.value) return t('common.actions.retry');
  return t(
    isLoggedIn.value ? 'groups.actions.join' : 'groups.actions.sign_up_to_join',
  );
});

function handleLater() {
  if (!invite.value) return;
  clearPendingInvite();
  void router.push({ name: 'groups' });
}
</script>

<template>
  <GroupJoinPanel
    :title="t(isInvalid ? 'groups.join.invalid.title' : 'groups.join.title')"
    :description="
      t(
        isInvalid
          ? 'groups.join.invalid.description'
          : 'groups.join.description',
      )
    "
    :group="
      invite
        ? { name: invite.groupName, avatarUrl: invite.avatarUrl }
        : undefined
    "
    :detail="memberCountLabel"
    :loading="loading"
    :broken="isInvalid"
    @submit="submitAction?.()"
  >
    <template #actions>
      <BaseButton
        type="submit"
        variant="action"
        :loading="joining"
        class="w-full"
        >{{ submitLabel }}
      </BaseButton>
    </template>

    <template v-if="invite" #secondary-actions>
      <BaseButton
        type="button"
        surface
        variant="ghost"
        class="w-full"
        @click="handleLater"
        >{{ t('groups.actions.later') }}
      </BaseButton>
    </template>
  </GroupJoinPanel>
</template>
