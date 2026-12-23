<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { Pencil, Plus, Trash2 } from '@lucide/vue';
import { useAnchoredMenu } from '@/common/composables/useAnchoredMenu';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import type { MenuAnchor } from '@/common/utils/menuAnchor';

/** The menu of a lesson being edited, or of all the lessons picked with it. */
const props = defineProps<{
  open: boolean;
  anchor: MenuAnchor | null;
  title?: string;
  /** Only deleting makes sense for several lessons at once. */
  several?: boolean;
}>();

const emit = defineEmits<{
  edit: [];
  addParallel: [];
  remove: [];
  close: [];
}>();

const { t } = useI18n();
const isMobile = useIsMobileViewport();

const menu = useTemplateRef<{ menuEl: HTMLElement | null }>('menu');
const menuStyles = useAnchoredMenu(menu, () =>
  props.open ? props.anchor : null,
);
</script>

<template>
  <Teleport to="body" :disabled="isMobile">
    <BaseMenu
      ref="menu"
      :open="open"
      :title="title"
      :class="!isMobile ? 'fixed! min-w-45' : ''"
      :style="!isMobile ? menuStyles : undefined"
      @close="emit('close')"
      @click.stop
    >
      <template v-if="!several">
        <BaseMenuButton :icon="Pencil" @click="emit('edit')">
          {{ t('schedule.editor.edit_lesson') }}
        </BaseMenuButton>
        <BaseMenuButton :icon="Plus" @click="emit('addParallel')">
          {{ t('schedule.actions.add_parallel_lesson') }}
        </BaseMenuButton>
        <BaseMenuDivider />
      </template>
      <BaseMenuButton danger :icon="Trash2" @click="emit('remove')">
        {{
          several
            ? t('schedule.actions.delete_lessons')
            : t('schedule.actions.delete_lesson')
        }}
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
