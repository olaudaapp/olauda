<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { RotateCw } from '@lucide/vue';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { useQrCode } from '@/common/composables/useQrCode';
import { useShareLink } from '@/common/composables/useShareLink';
import { useToast } from '@/common/composables/useToast';
import { useActiveInvites } from '@/modules/groups/composables/useActiveInvites';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { usePersonalInvite } from '@/modules/groups/composables/usePersonalInvite';
import { canManageInvites, inviteRoute } from '@/modules/groups/utils/invites';
import { timeUntil } from '@/modules/groups/utils/timeAgo';
import GroupInviteActiveLinks from './GroupInviteActiveLinks.vue';
import GroupInviteMenu from './GroupInviteMenu.vue';

const props = defineProps<{
  open: boolean;
  groupId: string;
}>();

defineEmits<{ cancel: [] }>();

const { t, locale } = useI18n();
const toast = useToast();
const { findGroup } = useGroups();
const { absoluteUrl } = useAbsoluteUrl();
const { canShare, shareLink } = useShareLink();

const mayManage = computed(() =>
  canManageInvites(findGroup(props.groupId)?.effectivePermissions ?? []),
);
const {
  now,
  groupLink,
  personalLinks,
  checking,
  creating,
  deletingIds,
  createGroupLink,
  deleteLinks,
} = useActiveInvites(props.groupId, () => mayManage.value);

// An open group link lets everyone in, so the dialog starts with it.
const prefersPersonal = ref(false);
const shownGroupLink = computed(() =>
  prefersPersonal.value ? null : groupLink.value,
);

const {
  token: personalToken,
  joined: personalJoined,
  error,
  createLink,
} = usePersonalInvite(
  props.groupId,
  () => props.open && !checking.value && !shownGroupLink.value,
);

const token = computed(() =>
  shownGroupLink.value ? shownGroupLink.value.token : personalToken.value,
);
const url = computed(() =>
  token.value ? absoluteUrl(inviteRoute(token.value)) : '',
);
const { qrCodeUrl } = useQrCode(url);
const joined = computed(
  () => shownGroupLink.value?.useCount ?? personalJoined.value,
);

/** The links for one person that still work, besides the one on screen. */
const otherLinks = computed(() =>
  personalLinks.value.filter((invite) => invite.token !== personalToken.value),
);
const showsOtherLinks = ref(false);

const title = computed(() => {
  if (showsOtherLinks.value) return t('groups.invites.active.title');
  return shownGroupLink.value
    ? t('groups.invites.group_link.title')
    : t('groups.invites.share.title');
});

function retry() {
  createLink().catch(() => {});
}

async function replacePersonalLink() {
  try {
    await createLink();
    toast(t('groups.success.new_link'));
  } catch {
    // The dialog shows why there is no link.
  }
}

function showGroupLink() {
  prefersPersonal.value = false;
  if (!groupLink.value) void createGroupLink();
}
</script>

<template>
  <BaseModal :open="open" class="max-w-md!" @cancel="$emit('cancel')">
    <template #title>{{ title }}</template>

    <template #corner>
      <GroupInviteMenu
        v-if="!showsOtherLinks && (otherLinks.length || shownGroupLink)"
        :title="title"
        :other-links="otherLinks.length"
        :deletable="!!shownGroupLink"
        @show-other-links="showsOtherLinks = true"
        @delete="shownGroupLink && deleteLinks([shownGroupLink.id])"
      />
    </template>

    <template #content>
      <GroupInviteActiveLinks
        v-if="showsOtherLinks"
        :invites="otherLinks"
        :deleting-ids="deletingIds"
        @delete="deleteLinks"
        @back="showsOtherLinks = false"
      />

      <template v-else>
        <p class="m-0 text-pretty text-on-ghost-muted">
          {{
            shownGroupLink
              ? t('groups.invites.group_link.description')
              : t('groups.invites.share.description')
          }}
        </p>

        <BaseLoadError v-if="error && !token" class="my-6" @retry="retry">
          {{ error }}
        </BaseLoadError>
        <div v-else class="mt-6 mb-5 flex flex-col items-center gap-3">
          <div class="grid size-50 place-items-center">
            <img
              v-if="qrCodeUrl"
              :src="qrCodeUrl"
              :alt="t('groups.invites.share.qr_code')"
              class="size-50 rounded-md"
            />
            <BaseSpinner v-else size="24px" />
          </div>

          <!-- As tall for both kinds of link, so switching moves nothing. -->
          <div
            class="flex min-h-11 flex-col items-center gap-1 text-center text-sm"
          >
            <BaseButton
              v-if="!shownGroupLink"
              type="button"
              size="sm"
              :icon="RotateCw"
              :disabled="!url"
              @click="replacePersonalLink"
            >
              {{ t('groups.actions.new_link') }}
            </BaseButton>
            <span v-else class="text-on-ghost-muted">
              {{
                t('groups.invites.group_link.expires', {
                  time: timeUntil(
                    new Date(shownGroupLink.expiresAt),
                    now,
                    locale,
                  ),
                  max: shownGroupLink.maxUses,
                })
              }}
            </span>
            <span role="status" class="font-semibold tabular-nums">
              <BaseNumericText
                v-if="joined"
                :value="t('groups.invites.joined', joined)"
              />
            </span>
          </div>
        </div>

        <!-- Halves of one row; on phones the labels need a row each. -->
        <div
          class="flex flex-col-reverse gap-2"
          :class="{ 'md:grid md:grid-cols-2': mayManage }"
        >
          <template v-if="mayManage">
            <BaseButton
              v-if="shownGroupLink"
              type="button"
              form
              full
              surface
              @click="prefersPersonal = true"
            >
              {{ t('groups.actions.show_personal_link') }}
            </BaseButton>
            <BaseButton
              v-else
              type="button"
              form
              full
              surface
              :loading="creating"
              @click="showGroupLink"
            >
              {{
                groupLink
                  ? t('groups.invites.group_link.title')
                  : t('groups.actions.get_group_link')
              }}
            </BaseButton>
          </template>
          <BaseButton
            type="button"
            form
            full
            variant="action"
            :disabled="!url"
            @click="shareLink(url)"
          >
            {{
              canShare
                ? t('groups.actions.share_link')
                : t('common.actions.copy_link')
            }}
          </BaseButton>
        </div>
      </template>
    </template>
  </BaseModal>
</template>
