<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { useFloating, offset, flip, shift, autoUpdate } from '@floating-ui/vue';
import { useI18n } from 'vue-i18n';
import { Flag, Info, Paperclip, Trash2 } from '@lucide/vue';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import type { MenuAnchor } from '@/common/utils/menuAnchor';
import type { NoteMenuAction } from '@/modules/notes/types';

const props = defineProps<{
  open: boolean;
  anchor: MenuAnchor | null;
  canAttachFiles: boolean;
  canDelete: boolean;
}>();

const emit = defineEmits<{
  (e: 'action', action: NoteMenuAction): void;
  (e: 'close'): void;
}>();

const { t } = useI18n();
const isMobile = useIsMobileViewport();

const menu = useTemplateRef<{ menuEl: HTMLElement | null }>('menu');
const menuEl = computed(() => menu.value?.menuEl ?? null);

// Without a reference while closed, the menu stops tracking its position.
const anchorElement = computed(() => {
  if (!props.open || !props.anchor) return null;
  const { x, y } = props.anchor;
  return { getBoundingClientRect: () => new DOMRect(x, y, 0, 0) };
});

const { floatingStyles, isPositioned } = useFloating(anchorElement, menuEl, {
  strategy: 'fixed',
  placement: 'bottom-end',
  whileElementsMounted: autoUpdate,
  transform: false,
  middleware: [
    offset(4),
    flip({ fallbackPlacements: ['bottom-start', 'top-end', 'top-start'] }),
    shift({ padding: 8 }),
  ],
});

const menuStyles = computed(() => ({
  ...floatingStyles.value,
  opacity: isPositioned.value ? undefined : 0,
}));
</script>

<template>
  <Teleport to="body" :disabled="isMobile">
    <BaseMenu
      ref="menu"
      :open="open"
      :class="!isMobile ? 'fixed! z-[10000]! min-w-45' : ''"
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
