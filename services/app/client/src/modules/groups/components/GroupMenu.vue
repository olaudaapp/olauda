<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { LogOut, Settings, UserRoundPlus } from '@lucide/vue';
import { useAnchoredMenu } from '@/common/composables/useAnchoredMenu';
import { useIsMobileViewport } from '@/common/composables/useViewport';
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
  inviteMember,
  openGroupSettings,
  leaveGroup,
} = useGroupMenuActions();

const menu = useTemplateRef<{ menuEl: HTMLElement | null }>('menu');
const menuStyles = useAnchoredMenu(menu, () =>
  props.open ? props.anchor : null,
);

function invite(group: UserGroup) {
  emit('close');
  void inviteMember(group.id);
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
      :class="!isMobile ? 'fixed! min-w-45' : ''"
      :style="!isMobile ? menuStyles : undefined"
      @close="emit('close')"
    >
      <template v-if="group">
        <BaseMenuButton
          v-if="canInviteMembers(group)"
          :icon="UserRoundPlus"
          :disabled="pending"
          @click="invite(group)"
        >
          {{ t('groups.actions.invite') }}
        </BaseMenuButton>

        <BaseMenuButton :icon="Settings" @click="openSettings(group)">
          {{ t('groups.settings.title') }}
        </BaseMenuButton>

        <BaseMenuDivider />

        <BaseMenuButton
          :icon="LogOut"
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
