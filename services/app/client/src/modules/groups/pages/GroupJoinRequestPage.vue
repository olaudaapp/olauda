<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { apiErrorMessage } from '@/api/errors';
import type { JoinRequestStatus } from '@/api/schema';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useToast } from '@/common/composables/useToast';
import { haptic } from '@/common/utils/haptics';
import { useSession } from '@/modules/auth/composables/useSession';
import { saveLoginReturn } from '@/modules/auth/utils/loginReturn';
import GroupJoinPanel from '@/modules/groups/components/GroupJoinPanel.vue';
import { useAskToJoin } from '@/modules/groups/composables/useAskToJoin';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useJoinRequest } from '@/modules/groups/composables/useJoinRequest';
import { useJoinRequestActions } from '@/modules/groups/composables/useJoinRequestActions';
import { useOwnJoinRequests } from '@/modules/groups/composables/useOwnJoinRequests';
import { useInviteModal } from '@/modules/groups/stores/useInviteModal';

const props = defineProps<{ token: string }>();

interface Action {
  label: string;
  run: () => unknown;
}

interface View {
  title: string;
  description: string;
  primary: Action;
  secondary?: Action;
}

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const toast = useToast();
const { isLoggedIn } = useSession();
const { homeRoute } = useGroups();
const inviteModal = useInviteModal();
const { sendLink } = useAskToJoin();
const { allowToJoin, joinAsAllowed } = useJoinRequestActions();
const { findOwnRequestByToken, saveOwnRequest } = useOwnJoinRequests();

const query = useJoinRequest(() => props.token);
const { data: request, isPending: loading, refetch } = query;
useLoadErrorToast(query, (error) =>
  apiErrorMessage(error, t('groups.errors.load_join_request')),
);

const ownRequest = computed(() => findOwnRequestByToken(props.token));
const isOwn = computed(
  () => !!ownRequest.value || request.value?.askedByViewer === true,
);
const isWorking = ref(false);

async function work(action: () => Promise<void>) {
  if (isWorking.value) return;
  isWorking.value = true;
  try {
    await action();
  } finally {
    isWorking.value = false;
  }
}

const allow = () =>
  work(async () => {
    const result = await allowToJoin(props.token);
    if (result.ok) haptic('success');
    else if (result.error) toast.error(result.error);
  });

const join = () =>
  work(async () => {
    const result = await joinAsAllowed(props.token);
    if (result.ok) {
      haptic('success');
      await router.push(result.opens);
    } else if (result.error) toast.error(result.error);
  });

/** Comes back to this page, where a member may be the one to allow it. */
function signIn() {
  saveLoginReturn(route.fullPath);
  void router.push({ name: 'login' });
}

/** They chose to join already, so they do once they have an account. */
function signUpToJoin() {
  if (ownRequest.value) {
    saveOwnRequest({ ...ownRequest.value, confirmedAt: Date.now() });
  }
  saveLoginReturn(route.fullPath);
  void router.push({ name: 'register' });
}

const leave = computed<Action>(() =>
  isLoggedIn.value
    ? {
        label: t('groups.actions.go_to_groups'),
        run: () => router.push(homeRoute.value),
      }
    : { label: t('auth.actions.sign_in'), run: signIn },
);

/** For whoever asked. */
function ownView(groupName: string, isAllowed: boolean): View {
  if (!isAllowed) {
    return {
      title: t('groups.join_request.waiting.title'),
      description: t('groups.join_request.waiting.description'),
      primary: {
        label: t('groups.actions.ask_again'),
        run: () => sendLink(groupName, props.token),
      },
      secondary: isLoggedIn.value ? leave.value : undefined,
    };
  }
  return {
    title: t('groups.join.title'),
    description: t('groups.join_request.allowed.description_own'),
    primary: isLoggedIn.value
      ? { label: t('groups.actions.join'), run: join }
      : { label: t('groups.actions.sign_up_to_join'), run: signUpToJoin },
    secondary: isLoggedIn.value
      ? { label: t('groups.actions.later'), run: leave.value.run }
      : leave.value,
  };
}

/** For the group's members, who find the link in their chat. */
function memberView(
  groupId: string,
  status: JoinRequestStatus,
  mayAllow: boolean,
): View {
  const open: Action = {
    label: t('groups.actions.open_group'),
    run: () => router.push({ name: 'group-home', params: { groupId } }),
  };
  if (status !== 'waiting') {
    return {
      title: t(`groups.join_request.${status}.title`),
      description: t(`groups.join_request.${status}.description`),
      primary: open,
      // Where one person asks, more may follow.
      secondary: mayAllow
        ? {
            label: t('groups.actions.invite'),
            run: () => inviteModal.open({ groupId }),
          }
        : undefined,
    };
  }
  if (!mayAllow) return { ...othersView('waiting'), primary: open };
  return {
    title: t('groups.join_request.confirm.title'),
    description: t('groups.join_request.confirm.description'),
    primary: { label: t('common.actions.allow'), run: allow },
    secondary: { label: t('groups.actions.later'), run: open.run },
  };
}

/** For everyone the link is of no use to. */
function othersView(status: JoinRequestStatus): View {
  const primary = leave.value;
  switch (status) {
    case 'waiting':
      return {
        title: t('groups.join_request.others.title'),
        description: t('groups.join_request.others.description'),
        primary,
      };
    case 'allowed':
      return {
        title: t('groups.join_request.allowed.title'),
        description: t('groups.join_request.allowed.description_others'),
        primary,
      };
    case 'joined':
      return {
        title: t('groups.join_request.joined.title'),
        description: t('groups.join_request.joined.description'),
        primary,
      };
  }
}

const view = computed<View | null>(() => {
  if (loading.value) return null;
  if (request.value === null) {
    return {
      title: t('groups.join_request.closed.title'),
      description: t('groups.join_request.closed.description'),
      primary: leave.value,
    };
  }
  if (!request.value) {
    return {
      ...othersView('waiting'),
      primary: { label: t('common.actions.retry'), run: () => refetch() },
    };
  }

  const { status, groupId, groupName, viewerMayAllow } = request.value;
  if (groupId) return memberView(groupId, status, viewerMayAllow);
  if (isOwn.value && status !== 'joined') {
    return ownView(groupName, status === 'allowed');
  }
  return othersView(status);
});

watchEffect(() => {
  if (view.value) document.title = `${view.value.title} | Olauda`;
});

// Whoever asked and is in by now, on this device or another, has nothing left
// to do here.
watch(
  request,
  (current) => {
    if (!isOwn.value || !current?.groupId || isWorking.value) return;
    void router.replace({
      name: 'group-home',
      params: { groupId: current.groupId },
    });
  },
  { immediate: true },
);
</script>

<template>
  <GroupJoinPanel
    :title="view?.title"
    :description="view?.description"
    :group="
      request
        ? { name: request.groupName, avatarUrl: request.avatarUrl }
        : undefined
    "
    :loading="loading"
    :broken="request === null"
    @submit="view?.primary.run()"
  >
    <template v-if="view" #actions>
      <BaseButton
        type="submit"
        variant="action"
        :loading="isWorking"
        class="w-full"
      >
        {{ view.primary.label }}
      </BaseButton>
    </template>

    <template v-if="view?.secondary" #secondary-actions>
      <BaseButton
        type="button"
        surface
        variant="ghost"
        class="w-full"
        @click="view.secondary.run"
      >
        {{ view.secondary.label }}
      </BaseButton>
    </template>
  </GroupJoinPanel>
</template>
