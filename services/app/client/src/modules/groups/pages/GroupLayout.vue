<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { Ban } from '@lucide/vue';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { provideGroupCreateContext } from '@/modules/groups/composables/useGroupCreateContext';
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

provideGroupCreateContext();

// Superadmins keep access to review a banned group, as the server lets them.
const isLockedOut = computed(
  () => findGroup(groupId)?.banned === true && !userStore.isSuperadmin,
);

const isOnTab = computed(() => {
  const current = route.meta.navItem ?? route.name;
  return typeof current === 'string' && GROUP_TABS.has(current);
});
</script>

<template>
  <BaseEmptyState v-if="isLockedOut" :icon="Ban" class="flex-1">
    {{ t('groups.banned.title') }}
    <template #message>{{ t('groups.banned.description') }}</template>
  </BaseEmptyState>
  <template v-else>
    <GroupCreateMenu v-if="isOnTab" />
    <GroupMutedNotice class="mx-4 mt-4" />
    <router-view />
  </template>
</template>
