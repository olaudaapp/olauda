<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAnchoredMenu } from '@/common/composables/useAnchoredMenu';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { InviteIcon, LeaveIcon, SettingsIcon } from '@/common/icons';
import type { UserGroup } from '@/modules/groups/composables/useGroups';
import type { MenuAnchor } from '@/common/utils/menuAnchor';
import { useGroupMenuActions } from '@/modules/groups/composables/useGroupMenuActions';

const props = defineProps<{
  open: boolean;
  group: UserGroup | null;
  anchor: MenuAnchor | null;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const { t } = useI18n();
const isMobile = useIsMobileViewport();
const {
  pending,
  canInviteMembers,
  inviteMembers,
  openGroupSettings,
  leaveGroup,
} = useGroupMenuActions();

const menu = useTemplateRef<{ menuEl: HTMLElement | null }>('menu');
const menuStyles = useAnchoredMenu(menu, () =>
  props.open ? props.anchor : null,
);

function invite(group: UserGroup) {
  emit('close');
  inviteMembers(group.id);
}

function openSettings(group: UserGroup) {
  emit('close');
  openGroupSettings(group.id);
}

function leave(group: UserGroup) {
  emit('close');
  void leaveGroup(group);
}
</script>

<template>
  <Teleport to="body" :disabled="isMobile">
    <BaseMenu
      ref="menu"
      :open="open && !!group"
      :title="group?.name"
      :style="menuStyles"
      @close="emit('close')"
    >
      <template v-if="group">
        <BaseMenuButton
          v-if="canInviteMembers(group)"
          :icon="InviteIcon"
          @click="invite(group)"
        >
          {{ t('groups.actions.invite') }}
        </BaseMenuButton>

        <BaseMenuButton :icon="SettingsIcon" @click="openSettings(group)">
          {{ t('groups.settings.title') }}
        </BaseMenuButton>

        <BaseMenuDivider />

        <BaseMenuButton
          :icon="LeaveIcon"
          danger
          :disabled="pending"
          @click="leave(group)"
        >
          {{ t('groups.actions.leave') }}
        </BaseMenuButton>
      </template>
    </BaseMenu>
  </Teleport>
</template>
