<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAnchoredMenu } from '@/common/composables/useAnchoredMenu';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import {
  DeleteIcon,
  FilesIcon,
  InfoIcon,
  ReportIcon,
  StopSharingIcon,
} from '@/common/icons';
import type { MenuAnchor } from '@/common/utils/menuAnchor';
import type { NoteMenuAction } from '@/modules/notes/types';

const props = defineProps<{
  open: boolean;
  anchor: MenuAnchor | null;
  canAttachFiles: boolean;
  canStopSharing: boolean;
  canDelete: boolean;
}>();

const emit = defineEmits<{
  (e: 'action', action: NoteMenuAction): void;
  (e: 'close'): void;
}>();

const { t } = useI18n();
const isMobile = useIsMobileViewport();

const menu = useTemplateRef<{ menuEl: HTMLElement | null }>('menu');
const menuStyles = useAnchoredMenu(
  menu,
  () => (props.open ? props.anchor : null),
  'end',
);
</script>

<template>
  <Teleport to="body" :disabled="isMobile">
    <BaseMenu
      ref="menu"
      :open="open"
      :style="menuStyles"
      @close="emit('close')"
      @click.stop
    >
      <template v-if="canAttachFiles">
        <BaseMenuButton :icon="FilesIcon" @click="emit('action', 'files')">
          {{ t('tasks.actions.add_files') }}
        </BaseMenuButton>
        <BaseMenuDivider />
      </template>

      <BaseMenuButton
        v-if="canStopSharing"
        :icon="StopSharingIcon"
        @click="emit('action', 'stopSharing')"
      >
        {{ t('shares.actions.stop_sharing') }}
      </BaseMenuButton>

      <BaseMenuButton :icon="InfoIcon" @click="emit('action', 'info')">
        {{ t('tasks.actions.info') }}
      </BaseMenuButton>

      <BaseMenuDivider />

      <BaseMenuButton :icon="ReportIcon" @click="emit('action', 'report')">
        {{ t('tasks.actions.report') }}
      </BaseMenuButton>

      <BaseMenuButton
        v-if="canDelete"
        danger
        :icon="DeleteIcon"
        @click="emit('action', 'delete')"
      >
        {{ t('common.actions.delete') }}
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
