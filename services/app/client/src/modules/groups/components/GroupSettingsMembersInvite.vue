<script setup lang="ts">
import { computed, ref } from 'vue';
import { Check, Copy, Share } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { useTimeoutFn } from '@vueuse/core';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useInviteModal } from '@/modules/groups/stores/useInviteModal';
import { useToast } from '@/common/composables/useToast';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { inviteRoute, type InviteStatus } from '@/modules/groups/utils/invites';
import { groupMemberRoute } from '@/modules/groups/utils/routes';
import type { GroupInviteLog } from '@/modules/groups/types';

const props = defineProps<{
  invite: GroupInviteLog;
  status: InviteStatus;
  revoking: boolean;
}>();
defineEmits<{ revoke: [] }>();

const { t, locale } = useI18n();
const groupId = useGroupPageId();
const inviteModal = useInviteModal();
const toast = useToast();
const { absoluteUrl } = useAbsoluteUrl();
const token = computed(() =>
  props.status === 'active' ? props.invite.token : null,
);
const url = computed(() =>
  token.value ? absoluteUrl(inviteRoute(token.value)) : '',
);
const outcome = computed(() => {
  if (props.status === 'used') return t('groups.invites.used_by');
  if (props.status === 'revoked') return t('groups.invites.revoked_by');
  return t(`groups.invites.status.${props.status}`);
});
const actor = computed(() =>
  props.invite.usedAt
    ? { id: props.invite.usedBy, name: props.invite.usedByName }
    : { id: props.invite.revokedBy, name: props.invite.revokedByName },
);
const eventAt = computed(
  () => props.invite.usedAt ?? props.invite.revokedAt ?? props.invite.expiresAt,
);
const dateTime = computed(
  () =>
    new Intl.DateTimeFormat(locale.value, {
      dateStyle: 'short',
      timeStyle: 'short',
    }),
);
const copied = ref(false);
const { start: resetCopied } = useTimeoutFn(
  () => (copied.value = false),
  3000,
  { immediate: false },
);

async function copyLink() {
  if (!token.value) return;
  try {
    await navigator.clipboard.writeText(url.value);
    copied.value = true;
    resetCopied();
  } catch {
    toast.error(t('common.errors.copy_link'));
  }
}
</script>

<template>
  <div
    class="@container flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
  >
    <div
      class="min-w-0 flex flex-col gap-1 text-sm text-on-ghost-muted wrap-anywhere"
    >
      <div class="flex flex-wrap items-baseline gap-x-2">
        <span
          class="text-base font-semibold"
          :class="{
            'text-success': status === 'active',
            'text-on-ghost': status === 'used',
            'text-danger': status === 'revoked',
          }"
          >{{ outcome }}</span
        >
        <span
          v-if="token"
          dir="rtl"
          class="max-w-24 truncate font-mono select-all"
          ><bdi dir="ltr">{{ url }}</bdi></span
        >
        <template v-else-if="invite.usedAt || invite.revokedAt">
          <BaseLink
            v-if="actor.id && actor.name"
            inline
            :to="groupMemberRoute(groupId, actor.id)"
            >{{ actor.name }}</BaseLink
          >
          <span v-else>{{ actor.name || t('common.unknown') }}</span>
        </template>
        <time v-if="!token" :datetime="eventAt">{{
          dateTime.format(new Date(eventAt))
        }}</time>
      </div>
      <div v-if="token" class="text-on-ghost">
        {{
          t('groups.invites.expires', {
            date: dateTime.format(new Date(eventAt)),
          })
        }}
      </div>
      <div class="flex flex-wrap items-baseline gap-x-1">
        <span>{{ t('groups.invites.created_by') }}</span>
        <BaseLink
          v-if="invite.createdBy && invite.createdByName"
          inline
          :to="groupMemberRoute(groupId, invite.createdBy)"
          >{{ invite.createdByName }}</BaseLink
        >
        <span v-else>{{
          invite.createdByName || t('groups.invites.system')
        }}</span>
        <time class="ml-1" :datetime="invite.createdAt">{{
          dateTime.format(new Date(invite.createdAt))
        }}</time>
      </div>
    </div>
    <div v-if="token" class="flex flex-wrap items-center gap-2 sm:justify-end">
      <BaseButton
        surface
        class="max-sm:px-3!"
        :icon="copied ? Check : Copy"
        :aria-label="
          copied ? t('common.success.copy_link') : t('common.actions.copy_link')
        "
        @click="copyLink"
      >
        <span class="hidden @xs:inline">{{
          t('common.actions.copy_link')
        }}</span>
      </BaseButton>
      <BaseTooltip :content="t('groups.actions.share_link')" placement="bottom">
        <BaseButton
          surface
          :icon="Share"
          :aria-label="t('groups.actions.share_link')"
          @click="inviteModal.open({ groupId, token })"
        />
      </BaseTooltip>
      <BaseButton
        class="text-danger! px-3! max-sm:ml-auto"
        :loading="revoking"
        @click="$emit('revoke')"
        >{{ t('groups.actions.revoke') }}</BaseButton
      >
    </div>
  </div>
</template>
