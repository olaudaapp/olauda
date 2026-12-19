<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { ListTodo, NotebookPen, Pencil } from '@lucide/vue';
import { useAnchoredMenu } from '@/common/composables/useAnchoredMenu';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import type { MenuAnchor } from '@/common/utils/menuAnchor';
import type { ScheduleLessonMenuAction } from '@/modules/schedule/types';

const props = defineProps<{
  open: boolean;
  anchor: MenuAnchor | null;
  title?: string;
  canAddTask: boolean;
  canAddNote: boolean;
  canChange: boolean;
  hasChange?: boolean;
  changeDisabled?: boolean;
}>();

const emit = defineEmits<{
  (e: 'action', action: ScheduleLessonMenuAction): void;
  (e: 'close'): void;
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
      <BaseMenuButton
        v-if="canAddTask"
        :icon="ListTodo"
        @click="emit('action', 'addTask')"
      >
        {{ t('schedule.actions.add_task') }}
      </BaseMenuButton>

      <BaseMenuButton
        v-if="canAddNote"
        :icon="NotebookPen"
        @click="emit('action', 'addNote')"
      >
        {{ t('schedule.actions.add_note') }}
      </BaseMenuButton>

      <BaseMenuDivider v-if="(canAddTask || canAddNote) && canChange" />

      <BaseMenuButton
        v-if="canChange"
        :icon="Pencil"
        :disabled="changeDisabled"
        @click="emit('action', 'change')"
      >
        {{
          hasChange
            ? t('schedule.actions.edit_change')
            : t('schedule.actions.add_change')
        }}
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
