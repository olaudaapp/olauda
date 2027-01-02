<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  Paperclip,
  Share,
  EyeOff,
  Flag,
  Trash2,
  Pin,
  PinOff,
  Archive,
  ArchiveRestore,
  Info,
  MessageSquarePlus,
} from '@lucide/vue';
import { useAnchoredMenu } from '@/common/composables/useAnchoredMenu';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import type { TaskMenuAction } from '@/modules/tasks/types';
import type { MenuAnchor } from '@/common/utils/menuAnchor';

const props = defineProps<{
  open: boolean;
  anchor: MenuAnchor | null;
  isPinned: boolean;
  isInArchive: boolean;
  /** Nobody else sees it, so there is nobody to share it with or report it to. */
  isPrivate: boolean;
  // Content edits are offered only on the task's own page, never on a card.
  canAttachFiles?: boolean;
  canAddNote?: boolean;
  canStopSharing: boolean;
  canDelete: boolean;
}>();

const emit = defineEmits<{
  (e: 'action', action: TaskMenuAction): void;
  (e: 'close'): void;
}>();

const { t } = useI18n();
const isMobile = useIsMobileViewport();

const menu = useTemplateRef<{ menuEl: HTMLElement | null }>('menu');
const menuStyles = useAnchoredMenu(menu, () =>
  props.open ? props.anchor : null,
);

function select(action: TaskMenuAction) {
  emit('action', action);
}
</script>

<template>
  <Teleport to="body" :disabled="isMobile">
    <BaseMenu
      ref="menu"
      :open="open"
      :style="menuStyles"
      @close="$emit('close')"
      @click.stop
    >
      <BaseMenuButton
        v-if="canAttachFiles"
        :icon="Paperclip"
        @click="select('files')"
      >
        {{ t('tasks.actions.add_files') }}
      </BaseMenuButton>

      <BaseMenuButton
        v-if="canAddNote"
        :icon="MessageSquarePlus"
        @click="select('addNote')"
      >
        {{ t('tasks.actions.add_remark') }}
      </BaseMenuButton>

      <BaseMenuDivider v-if="canAttachFiles || canAddNote" />

      <BaseMenuButton :icon="isPinned ? PinOff : Pin" @click="select('pin')">
        {{ isPinned ? t('tasks.actions.unpin') : t('tasks.actions.pin') }}
      </BaseMenuButton>

      <BaseMenuButton
        :icon="isInArchive ? ArchiveRestore : Archive"
        @click="select('archive')"
      >
        {{
          isInArchive
            ? t('tasks.actions.unarchive')
            : t('tasks.actions.archive')
        }}
      </BaseMenuButton>

      <BaseMenuDivider />

      <BaseMenuButton v-if="!isPrivate" :icon="Share" @click="select('share')">
        {{ t('tasks.actions.share') }}
      </BaseMenuButton>

      <BaseMenuButton
        v-if="canStopSharing"
        :icon="EyeOff"
        @click="select('stopSharing')"
      >
        {{ t('shares.actions.stop_sharing') }}
      </BaseMenuButton>

      <BaseMenuButton :icon="Info" @click="select('info')">
        {{ t('tasks.actions.info') }}
      </BaseMenuButton>

      <BaseMenuDivider v-if="!isPrivate || canDelete" />

      <BaseMenuButton v-if="!isPrivate" :icon="Flag" @click="select('report')">
        {{ t('tasks.actions.report') }}
      </BaseMenuButton>

      <BaseMenuButton
        v-if="canDelete"
        danger
        :icon="Trash2"
        @click="select('delete')"
      >
        {{ t('common.actions.delete') }}
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
