<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { Paperclip } from '@lucide/vue';
import { apiErrorMessage } from '@/api/errors';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useToast } from '@/common/composables/useToast';
import { entranceDelay } from '@/common/utils/entrance';
import { haptic } from '@/common/utils/haptics';
import { useSession } from '@/modules/auth/composables/useSession';
import { saveLoginReturn } from '@/modules/auth/utils/loginReturn';
import { useAskToJoin } from '@/modules/groups/composables/useAskToJoin';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useJoinRequest } from '@/modules/groups/composables/useJoinRequest';
import { useJoinRequestActions } from '@/modules/groups/composables/useJoinRequestActions';
import { useOwnJoinRequests } from '@/modules/groups/composables/useOwnJoinRequests';
import { joinRequestRoute } from '@/modules/groups/utils/joinRequests';
import ShareNote from '@/modules/shares/components/ShareNote.vue';
import ShareTask from '@/modules/shares/components/ShareTask.vue';
import { useShare } from '@/modules/shares/composables/useShare';
import { useShareReport } from '@/modules/shares/composables/useShareReport';
import type { ShareTarget } from '@/modules/shares/types';
import { contentRoute } from '@/modules/shares/utils/routes';
import TaskReportModal from '@/modules/tasks/components/TaskReportModal.vue';

const props = defineProps<{
  token: string;
  groupId: string;
  target: ShareTarget;
}>();

const GROUP_ENTRANCE_ORDER = 1;
const ACTIONS_ENTRANCE_ORDER = 2;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const toast = useToast();
const { isLoggedIn } = useSession();
const { findGroup, homeRoute } = useGroups();

const query = useShare(() => props.token);
const { data: share, refetch } = query;
useLoadErrorToast(query, (error) =>
  apiErrorMessage(error, t('shares.errors.load')),
);

// A request made for the group earlier counts for everything shared from it.
const { findOwnRequest, saveOwnRequest, forgetOwnRequest } =
  useOwnJoinRequests();
const ownRequest = computed(() => findOwnRequest(props.groupId));
const { data: request, isLoading: isRequestLoading } = useJoinRequest(
  () => ownRequest.value?.token ?? null,
);
const { isAsking, askToJoin } = useAskToJoin();
const { joinAsAllowed } = useJoinRequestActions();

const isLoading = computed(
  () => query.isPending.value || isRequestLoading.value,
);
const joining = computed(() => {
  if (request.value?.status === 'allowed') return 'allowed';
  return ownRequest.value?.isSent ? 'waiting' : 'not-asked';
});

watch(
  [share, request],
  ([shown, asked]) => {
    const token = ownRequest.value?.token;
    if (!token || asked === undefined) return;
    if (asked === null || asked.status === 'joined') forgetOwnRequest(token);
    // What was shared may end before a member allows them to join.
    else if (shown === null) void router.replace(joinRequestRoute(token));
  },
  { immediate: true },
);

const {
  isReporting,
  isSending,
  category,
  reason,
  email,
  emailError,
  startReport,
  cancelReport,
  sendReport,
} = useShareReport(() => props.token);

watchEffect(() => {
  if (share.value) {
    document.title = `${share.value.content.title} | Olauda`;
  }
});

/** The address stays the link's own, which opens the content for members. */
function signIn() {
  saveLoginReturn(route.fullPath);
  void router.push({ name: 'login' });
}

function openContent() {
  return router.replace(contentRoute(props.groupId, props.target));
}

const isJoining = ref(false);

// Such as when they joined on another device.
watch(
  () => findGroup(props.groupId) !== null,
  (isMember) => {
    if (isMember && !isJoining.value) void openContent();
  },
);

async function join() {
  const asked = ownRequest.value;
  if (!asked || isJoining.value) return;
  if (!isLoggedIn.value) {
    // They chose to join already, so they do once they have an account.
    saveOwnRequest({ ...asked, confirmedAt: Date.now() });
    saveLoginReturn(route.fullPath);
    void router.push({ name: 'register' });
    return;
  }

  isJoining.value = true;
  try {
    const result = await joinAsAllowed(asked.token);
    if (result.ok) {
      haptic('success');
      // Anyone can write another group into the address.
      if (result.groupId === props.groupId) await openContent();
      else await router.replace(result.opens);
    } else if (result.error) toast.error(result.error);
  } finally {
    isJoining.value = false;
  }
}

function ask() {
  if (!share.value) return;
  void askToJoin(
    { id: props.groupId, name: share.value.groupName },
    props.token,
  );
}

const mainAction = computed(() => {
  if (isLoading.value) return null;
  if (!share.value) {
    return { label: t('common.actions.retry'), run: () => void refetch() };
  }
  switch (joining.value) {
    case 'allowed':
      return {
        label: isLoggedIn.value
          ? t('groups.actions.join')
          : t('groups.actions.sign_up_to_join'),
        run: () => void join(),
      };
    // Sends the same link once more, such as to another chat.
    case 'waiting':
      return { label: t('groups.actions.ask_again'), run: ask };
    default:
      return { label: t('groups.actions.ask_for_invite'), run: ask };
  }
});

const leaveLabel = computed(() =>
  isLoggedIn.value
    ? t('groups.actions.go_to_groups')
    : t('auth.actions.sign_in'),
);

function leave() {
  if (isLoggedIn.value) void router.push(homeRoute.value);
  else signIn();
}
</script>

<!-- What someone outside the group sees of a task or note that was shared with
     them, and how they get in. -->
<template>
  <BaseEmptyState v-if="share === null" :primary-action="leave">
    {{ t('shares.closed.title') }}
    <template #message>{{ t('shares.closed.description') }}</template>
    <template #primary-action-label>{{ leaveLabel }}</template>
  </BaseEmptyState>

  <div
    v-else
    class="flex w-full max-w-120 flex-col max-md:self-stretch"
    :aria-busy="isLoading"
  >
    <div v-if="share && !isLoading" class="flex flex-1 flex-col gap-12">
      <div class="flex flex-col gap-6 animate-enter max-md:flex-1">
        <ShareTask v-if="share.content.kind === 'task'" :task="share.content" />
        <ShareNote v-else :note="share.content" />
        <p v-if="share.content.fileCount" class="m-0 flex items-center gap-2">
          <Paperclip :size="18" class="shrink-0" />
          {{ t('shares.files', share.content.fileCount) }}
        </p>
        <BaseButton
          variant="ghost"
          size="sm"
          class="self-start -ml-3 text-on-ghost-muted"
          @click="startReport"
        >
          {{
            share.content.kind === 'task'
              ? t('tasks.actions.report_task')
              : t('notes.actions.report_note')
          }}
        </BaseButton>
      </div>

      <div
        class="flex items-center gap-3 animate-enter"
        :style="{ '--enter-delay': entranceDelay(GROUP_ENTRANCE_ORDER) }"
      >
        <BaseAvatar
          :name="share.groupName"
          :picture="share.avatarUrl ?? undefined"
          :size="10"
        />
        <div class="min-w-0" aria-live="polite">
          <div class="truncate text-base/5 font-semibold text-on-ghost">
            {{ share.groupName }}
          </div>
          <div class="text-sm text-pretty text-on-ghost-muted">
            <template v-if="joining === 'waiting'">{{
              t('groups.join_request.waiting.description')
            }}</template>
            <template v-else-if="joining === 'allowed'">{{
              t('groups.join_request.allowed.description_own')
            }}</template>
            <template v-else>{{ t('shares.members_see') }}</template>
          </div>
        </div>
      </div>
    </div>

    <BasePageActions
      v-if="mainAction"
      class="mt-6 animate-enter"
      :style="{ '--enter-delay': entranceDelay(ACTIONS_ENTRANCE_ORDER) }"
    >
      <BaseButton
        variant="action"
        class="w-full"
        :loading="isJoining || isAsking"
        @click="mainAction.run"
      >
        {{ mainAction.label }}
      </BaseButton>

      <template #secondary>
        <BaseButton surface variant="ghost" class="w-full" @click="leave">
          {{ leaveLabel }}
        </BaseButton>
      </template>
    </BasePageActions>

    <TaskReportModal
      v-if="share"
      v-model:category="category"
      v-model:reason="reason"
      v-model:email="email"
      :open="isReporting"
      :loading="isSending"
      :title="
        share.content.kind === 'note' ? t('notes.report.title') : undefined
      "
      :action-text="
        share.content.kind === 'note'
          ? t('notes.actions.report_note')
          : undefined
      "
      :asks-for-email="!isLoggedIn"
      :email-error="emailError"
      @confirm="sendReport(share.content.kind)"
      @cancel="cancelReport"
    />
  </div>
</template>
