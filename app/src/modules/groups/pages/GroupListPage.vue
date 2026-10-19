<script setup lang="ts">
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import { storeToRefs } from 'pinia';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useCreateGroupModal } from '@/modules/groups/stores/useCreateGroupModal';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { Plus, UsersRound } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import { entranceDelay } from '@/common/utils/entrance';
import { menuAnchor, type MenuAnchor } from '@/common/utils/menuAnchor';
import { useLongPress } from '@/common/composables/useLongPress';
import GroupMenu from '@/modules/groups/components/GroupMenu.vue';
import AppPageActions from '@/shell/components/AppPageActions.vue';
import { PROMINENT_ICON_CLASSES } from '@/shell/composables/usePageActions';

const { t } = useI18n();

const router = useRouter();
const userStore = useUserStore();
const createGroupModal = useCreateGroupModal();
const { user } = storeToRefs(userStore);
const { userGroups } = useGroups();

const navigatingGroupId = ref<string | null>(null);
const isSuperadmin = computed(() => user.value?.role === 'superadmin');

function roleLabel(role: string): string {
  const map: Record<string, string> = {
    admin: t('groups.roles.admin'),
    moderator: t('groups.roles.moderator'),
    user: t('groups.roles.member'),
    superadmin: t('admin.title'),
  };
  return map[role] || role;
}

async function navigateToGroup(groupId: string) {
  if (navigatingGroupId.value) return;
  navigatingGroupId.value = groupId;

  try {
    await router.push({ name: 'group-dashboard', params: { groupId } });
  } catch (err) {
    console.error('Navigation error:', err);
  } finally {
    navigatingGroupId.value = null;
  }
}

const isMenuOpen = ref(false);
const menuGroupId = ref<string | null>(null);
const menuPosition = ref<MenuAnchor | null>(null);
const menuGroup = computed(
  () => userGroups.value.find((g) => g.id === menuGroupId.value) ?? null,
);

// One hold is tracked for the whole list and resolved to a row from the event
// target, so each row needs no gesture state of its own.
const { handlers: longPressHandlers } = useLongPress(
  (event) => {
    const row = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-group-id]',
    );
    if (!row?.dataset.groupId) return;

    menuGroupId.value = row.dataset.groupId;
    menuPosition.value = menuAnchor(event);
    isMenuOpen.value = true;
  },
  { within: '[data-group-id]', grow: '[data-group-id]' },
);
</script>

<template>
  <div class="flex flex-1 flex-col md:p-4">
    <section v-if="userGroups.length > 0" class="max-md:pt-4 mb-9">
      <AppPageActions v-slot="{ docked, size }">
        <BaseTooltip
          :content="t('groups.actions.create')"
          :placement="docked ? 'top' : 'bottom'"
        >
          <BaseButton
            :variant="docked ? 'glass' : 'action'"
            :size="size"
            :aria-label="t('groups.actions.create')"
            :icon="Plus"
            :icon-classes="PROMINENT_ICON_CLASSES[size]"
            @click="createGroupModal.open()"
          />
        </BaseTooltip>
      </AppPageActions>

      <div class="flex flex-col" v-on="longPressHandlers">
        <div
          v-for="(group, index) in userGroups"
          :key="group.id"
          :data-group-id="group.id"
          class="long-press-target animate-enter"
          :style="{
            '--enter-delay': entranceDelay(index),
          }"
        >
          <BaseList
            :separator="index !== userGroups.length - 1"
            :disabled="navigatingGroupId === group.id"
            @click="navigateToGroup(group.id)"
          >
            <template #icon>
              <BaseAvatar
                :name="group.name"
                :picture="group.avatarUrl"
                :size="10"
              />
            </template>

            <template #label>{{ group.name }}</template>

            <template #desc>{{ roleLabel(group.role) }}</template>
          </BaseList>
        </div>
      </div>

      <GroupMenu
        :open="isMenuOpen"
        :group="menuGroup"
        :anchor="menuPosition"
        @close="isMenuOpen = false"
      />
    </section>

    <section
      v-if="!isSuperadmin && userGroups.length === 0"
      class="flex flex-1 flex-col max-md:p-4 animate-enter"
    >
      <BaseEmptyState
        class="flex-1"
        :icon="UsersRound"
        :primary-action="() => createGroupModal.open()"
      >
        {{ t('groups.list.empty.title') }}
        <template #message>{{ t('groups.list.empty.description') }}</template>
        <template #primary-action-label>{{
          t('groups.actions.create')
        }}</template>
      </BaseEmptyState>
    </section>
  </div>
</template>
