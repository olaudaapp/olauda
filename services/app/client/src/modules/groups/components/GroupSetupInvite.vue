<script setup lang="ts">
import { computed, ref } from 'vue';
import { whenever } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { useShareLink } from '@/common/composables/useShareLink';
import { useActiveInvites } from '@/modules/groups/composables/useActiveInvites';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { inviteRoute } from '@/modules/groups/utils/invites';
import GroupInviteCode from './GroupInviteCode.vue';

const props = defineProps<{ groupId: string }>();
const emit = defineEmits<{
  /** The link is out, or someone has joined with it already. */
  complete: [];
  done: [];
}>();

const { t } = useI18n();
const { findGroup } = useGroups();
const { absoluteUrl } = useAbsoluteUrl();
const { canShare, shareLink } = useShareLink();

// A standard group is a class, an Abitur group a whole year.
const groupType = findGroup(props.groupId)?.groupType ?? 'regular';

// Only the owner sets up a group nobody else is in yet, and may do anything.
const { now, groupLink, checking, creationError, ensureGroupLink } =
  useActiveInvites(props.groupId, () => true);
whenever(() => !checking.value && !groupLink.value, ensureGroupLink, {
  immediate: true,
});

const url = computed(() =>
  groupLink.value?.token ? absoluteUrl(inviteRoute(groupLink.value.token)) : '',
);

const hasShared = ref(false);
async function share() {
  await shareLink(url.value);
  hasShared.value = true;
}
const isDone = computed(() => hasShared.value || !!groupLink.value?.useCount);
whenever(isDone, () => emit('complete'), { immediate: true });
</script>

<!-- The last step of setting up a group: one link for everyone else. -->
<template>
  <h2>{{ t(`groups.setup.invite.titles.${groupType}`) }}</h2>
  <p class="m-0 mt-1 text-pretty text-on-ghost-muted">
    {{ t('groups.setup.invite.description') }}
  </p>

  <BaseLoadError
    v-if="creationError && !groupLink"
    class="my-auto"
    @retry="ensureGroupLink"
  >
    {{ creationError }}
  </BaseLoadError>
  <GroupInviteCode
    v-else
    class="my-auto py-8"
    :url="url"
    :joined="groupLink?.useCount ?? 0"
    :group-link="groupLink"
    :now="now"
  />

  <BaseStickyActions>
    <BaseButton form surface @click="$emit('done')">
      {{ isDone ? t('common.actions.done') : t('common.actions.skip') }}
    </BaseButton>
    <BaseButton form variant="action" :disabled="!url" @click="share">
      {{
        canShare
          ? t('groups.actions.share_link')
          : t('common.actions.copy_link')
      }}
    </BaseButton>
  </BaseStickyActions>
</template>
