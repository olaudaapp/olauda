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
import { AlertCircle } from '@lucide/vue';
import {
  clearPendingInvite,
  inviteRoute,
  savePendingInvite,
} from '@/modules/groups/utils/invites';
import { saveLoginReturn } from '@/modules/auth/utils/loginReturn';
import { entranceDelay } from '@/common/utils/entrance';

const props = defineProps<{ token: string }>();
const { acceptInvite } = useInvite();
const { homeRoute } = useGroups();
const { isLoggedIn } = useSession();

const ACTIVITY_INDICATOR_SPOKES = 8;
const AVATAR_SIZE = 48;

// The page chrome enters on mount; the invite details run their own wave once
// they arrive, so each order below counts from its own start.
const DESCRIPTION_ENTRANCE_ORDER = 1;
const ACTIONS_ENTRANCE_ORDER = 2;
const DETAIL_TITLE_ENTRANCE_ORDER = 1;
const DETAIL_SUBTITLE_ENTRANCE_ORDER = 2;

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
  <form
    novalidate
    class="flex flex-col w-full max-w-120 max-md:self-stretch md:max-h-[min(56rem,calc(100dvh-5rem))]"
    @submit.prevent="submitAction"
  >
    <div class="flex flex-col flex-1 justify-center gap-12">
      <div>
        <h1 class="text-center animate-enter">
          {{ t('groups.join.title') }}
        </h1>
        <p
          class="text-center m-0 animate-enter"
          :style="{
            '--enter-delay': entranceDelay(DESCRIPTION_ENTRANCE_ORDER),
          }"
        >
          {{ t('groups.join.description') }}
        </p>
      </div>

      <div
        v-if="loading || invite"
        class="flex flex-col gap-4 justify-center items-center text-center"
      >
        <div class="grid place-items-center size-48">
          <div
            v-if="loading"
            role="status"
            class="loading-reveal flex flex-col items-center gap-3 text-sm font-medium text-on-ghost-muted"
          >
            <div
              class="activity-indicator size-8"
              :style="{ '--spoke-count': ACTIVITY_INDICATOR_SPOKES }"
              aria-hidden="true"
            >
              <span
                v-for="spoke in ACTIVITY_INDICATOR_SPOKES"
                :key="spoke"
                class="activity-indicator-spoke"
                :style="{ '--spoke-index': spoke - 1 }"
              />
            </div>
            {{ t('common.states.loading') }}
          </div>
          <BaseAvatar
            v-else-if="invite"
            :name="invite.groupName"
            :picture="invite.avatarUrl ?? undefined"
            :size="AVATAR_SIZE"
            class="avatar-bloom"
          />
        </div>
        <div>
          <div class="min-h-lh font-bold text-3xl text-on-ghost">
            <span
              v-if="!loading"
              class="inline-block animate-enter"
              :style="{
                '--enter-delay': entranceDelay(DETAIL_TITLE_ENTRANCE_ORDER),
              }"
            >
              {{ invite?.groupName }}
            </span>
          </div>
          <div class="min-h-lh text-base text-on-ghost-muted">
            <span
              v-if="!loading"
              class="inline-block animate-enter"
              :style="{
                '--enter-delay': entranceDelay(DETAIL_SUBTITLE_ENTRANCE_ORDER),
              }"
            >
              {{ memberCountLabel }}
            </span>
          </div>
        </div>
      </div>

      <div v-else-if="isInvalid" class="flex flex-col items-center">
        <AlertCircle class="mb-4 text-danger avatar-bloom" :size="64" />
        <h2
          class="animate-enter"
          :style="{
            '--enter-delay': entranceDelay(DETAIL_TITLE_ENTRANCE_ORDER),
          }"
        >
          {{ t('groups.join.invalid.title') }}
        </h2>
        <p
          class="mt-0 max-w-sm animate-enter"
          :style="{
            '--enter-delay': entranceDelay(DETAIL_SUBTITLE_ENTRANCE_ORDER),
          }"
        >
          {{ t('groups.join.invalid.description') }}
        </p>
      </div>
    </div>

    <BasePageActions
      class="mt-16 animate-enter"
      :style="{ '--enter-delay': entranceDelay(ACTIONS_ENTRANCE_ORDER) }"
    >
      <BaseButton
        type="submit"
        variant="action"
        :loading="joining"
        class="w-full"
        >{{ submitLabel }}
      </BaseButton>

      <template v-if="invite" #secondary>
        <BaseButton
          type="button"
          surface
          variant="ghost"
          class="w-full"
          @click="handleLater"
          >{{ t('groups.actions.later') }}
        </BaseButton>
      </template>
    </BasePageActions>
  </form>
</template>

<style scoped>
/* Held back so an invite that resolves quickly never flashes a spinner. */
.loading-reveal {
  animation: fade-in 300ms var(--ease-settle) 400ms backwards;
}

/* The spokes of UIActivityIndicatorView: each fades on the same cycle,
   offset by its place in the ring, so the bright spoke sweeps clockwise. */
.activity-indicator {
  --spin-duration: 800ms;
  position: relative;
}

.activity-indicator-spoke {
  position: absolute;
  inset: 0;
  rotate: calc(var(--spoke-index) / var(--spoke-count) * 1turn);
  animation: spoke-fade var(--spin-duration) linear infinite;
  animation-delay: calc(
    var(--spoke-index) / var(--spoke-count) * var(--spin-duration) -
      var(--spin-duration)
  );
}

.activity-indicator-spoke::before {
  content: '';
  position: absolute;
  top: 0;
  left: 50%;
  width: 10%;
  height: 30%;
  translate: -50% 0;
  border-radius: 9999px;
  background: currentColor;
}

@keyframes spoke-fade {
  from {
    opacity: 1;
  }
  to {
    opacity: 0.2;
  }
}

/* Focus and scale settle on separate curves, as in animate-enter, but the
   avatar grows in place instead of rising so it reads as the page's focal point. */
.avatar-bloom {
  animation:
    bloom-focus 700ms var(--ease-settle) backwards,
    bloom-grow 1000ms var(--ease-spring) backwards;
}

@keyframes bloom-focus {
  from {
    opacity: 0;
    filter: blur(16px);
  }
}

@keyframes bloom-grow {
  from {
    transform: scale(0.8);
  }
}
</style>
