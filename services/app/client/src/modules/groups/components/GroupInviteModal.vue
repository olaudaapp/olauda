<script setup lang="ts">
import { computed, ref } from 'vue';
import { whenever } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import { RotateCw } from '@lucide/vue';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { useShareLink } from '@/common/composables/useShareLink';
import { useToast } from '@/common/composables/useToast';
import { useActiveInvites } from '@/modules/groups/composables/useActiveInvites';
import { useAloneInGroup } from '@/modules/groups/composables/useAloneInGroup';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { usePersonalInvite } from '@/modules/groups/composables/usePersonalInvite';
import { canManageInvites, inviteRoute } from '@/modules/groups/utils/invites';
import GroupInviteActiveLinks from './GroupInviteActiveLinks.vue';
import GroupInviteCode from './GroupInviteCode.vue';
import GroupInviteMenu from './GroupInviteMenu.vue';

const props = defineProps<{
  open: boolean;
  groupId: string;
}>();

defineEmits<{ cancel: [] }>();

const { t } = useI18n();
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
  hasHadGroupLink,
  personalLinks,
  checking: checkingLinks,
  creating,
  creationError,
  deletingIds,
  createGroupLink,
  ensureGroupLink,
  deleteLinks,
} = useActiveInvites(props.groupId, () => mayManage.value);
const { isAlone, checkingAlone } = useAloneInGroup(props.groupId);
const checking = computed(() => checkingLinks.value || checkingAlone.value);

const prefersPersonal = ref(false);
/**
 * At the very start everyone is still to come, so the first link is one for
 * all of them. After that, it is mostly one person at a time.
 */
const isStarting = computed(
  () => mayManage.value && isAlone.value && !hasHadGroupLink.value,
);
/** An open group link lets everyone in, so the dialog starts with it. */
const showsGroupLink = computed(
  () => !prefersPersonal.value && (!!groupLink.value || isStarting.value),
);
const shownGroupLink = computed(() =>
  showsGroupLink.value ? groupLink.value : null,
);
whenever(
  () =>
    props.open && !checking.value && showsGroupLink.value && !groupLink.value,
  ensureGroupLink,
  { immediate: true },
);

const {
  token: personalToken,
  joined: personalJoined,
  error: personalError,
  createLink,
} = usePersonalInvite(
  props.groupId,
  () => props.open && !checking.value && !showsGroupLink.value,
);

const error = computed(() =>
  showsGroupLink.value ? creationError.value : personalError.value,
);
const token = computed(() =>
  showsGroupLink.value ? shownGroupLink.value?.token : personalToken.value,
);
const url = computed(() =>
  token.value ? absoluteUrl(inviteRoute(token.value)) : '',
);
const joined = computed(() =>
  showsGroupLink.value
    ? (shownGroupLink.value?.useCount ?? 0)
    : personalJoined.value,
);

/** The links for one person that still work, besides the one on screen. */
const otherLinks = computed(() =>
  personalLinks.value.filter((invite) => invite.token !== personalToken.value),
);
const showsOtherLinks = ref(false);

const title = computed(() => {
  if (showsOtherLinks.value) return t('groups.invites.active.title');
  return showsGroupLink.value
    ? t('groups.invites.group_link.title')
    : t('groups.invites.share.title');
});

function retry() {
  if (showsGroupLink.value) ensureGroupLink();
  else createLink().catch(() => {});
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
            showsGroupLink
              ? t('groups.invites.group_link.description')
              : t('groups.invites.share.description')
          }}
        </p>

        <BaseLoadError v-if="error && !token" class="my-6" @retry="retry">
          {{ error }}
        </BaseLoadError>
        <GroupInviteCode
          v-else
          class="mt-6 mb-5"
          :url="url"
          :joined="joined"
          :group-link="shownGroupLink"
          :now="now"
        >
          <BaseButton
            v-if="!showsGroupLink"
            type="button"
            size="sm"
            :icon="RotateCw"
            :disabled="!url"
            @click="replacePersonalLink"
          >
            {{ t('groups.actions.new_link') }}
          </BaseButton>
        </GroupInviteCode>

        <!-- Halves of one row; on phones the labels need a row each. -->
        <div
          class="flex flex-col-reverse gap-2"
          :class="{ 'md:grid md:grid-cols-2': mayManage }"
        >
          <template v-if="mayManage">
            <BaseButton
              v-if="showsGroupLink"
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
