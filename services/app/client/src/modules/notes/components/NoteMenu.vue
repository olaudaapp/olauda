<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { EyeOff, Flag, Info, Paperclip, Trash2 } from '@lucide/vue';
import { useAnchoredMenu } from '@/common/composables/useAnchoredMenu';
import { useIsMobileViewport } from '@/common/composables/useViewport';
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
      :class="!isMobile ? 'fixed! min-w-45' : ''"
      :style="!isMobile ? menuStyles : undefined"
      @close="emit('close')"
      @click.stop
    >
      <template v-if="canAttachFiles">
        <BaseMenuButton :icon="Paperclip" @click="emit('action', 'files')">
          {{ t('tasks.actions.add_files') }}
        </BaseMenuButton>
        <BaseMenuDivider />
      </template>

      <BaseMenuButton
        v-if="canStopSharing"
        :icon="EyeOff"
        @click="emit('action', 'stopSharing')"
      >
        {{ t('shares.actions.stop_sharing') }}
      </BaseMenuButton>

      <BaseMenuButton :icon="Info" @click="emit('action', 'info')">
        {{ t('tasks.actions.info') }}
      </BaseMenuButton>

      <BaseMenuDivider />

      <BaseMenuButton :icon="Flag" @click="emit('action', 'report')">
        {{ t('tasks.actions.report') }}
      </BaseMenuButton>

      <BaseMenuButton
        v-if="canDelete"
        danger
        :icon="Trash2"
        @click="emit('action', 'delete')"
      >
        {{ t('common.actions.delete') }}
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
