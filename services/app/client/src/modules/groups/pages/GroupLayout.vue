<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { BanIcon } from '@/common/icons';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import GroupCreateMenu from '@/modules/groups/components/GroupCreateMenu.vue';
import GroupMutedNotice from '@/modules/groups/components/GroupMutedNotice.vue';

const GROUP_TABS = new Set([
  'group-home',
  'group-tasks',
  'group-schedule',
  'group-notes',
]);

const { t } = useI18n();
const route = useRoute();
const { findGroup } = useGroups();
const userStore = useUserStore();
const groupId = useGroupPageId();

// Superadmins keep access to review a banned group, as the server lets them.
const isLockedOut = computed(
  () => findGroup(groupId)?.banned === true && !userStore.isSuperadmin,
);

const isOnTab = computed(() => {
  // Its own steps are all there is to do there.
  if (route.name === 'group-schedule-setup') return false;
  const current = route.meta.navItem ?? route.name;
  return typeof current === 'string' && GROUP_TABS.has(current);
});
</script>

<template>
  <BaseEmptyState
    v-if="isLockedOut"
    :message="t('groups.banned.description')"
    :icon="BanIcon"
    class="flex-1"
  >
    {{ t('groups.banned.title') }}
  </BaseEmptyState>
  <template v-else>
    <GroupCreateMenu v-if="isOnTab" :group-id="groupId" />
    <GroupMutedNotice />
    <router-view />
  </template>
</template>
