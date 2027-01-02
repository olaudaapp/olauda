<script setup lang="ts">
import { useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAnchoredMenu } from '@/common/composables/useAnchoredMenu';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import { NoteIcon, ScheduleChangeIcon, TaskIcon } from '@/common/icons';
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
      :style="menuStyles"
      @close="emit('close')"
      @click.stop
    >
      <BaseMenuButton
        v-if="canAddTask"
        :icon="TaskIcon"
        @click="emit('action', 'addTask')"
      >
        {{ t('schedule.actions.add_task') }}
      </BaseMenuButton>

      <BaseMenuButton
        v-if="canAddNote"
        :icon="NoteIcon"
        @click="emit('action', 'addNote')"
      >
        {{ t('schedule.actions.add_note') }}
      </BaseMenuButton>

      <BaseMenuDivider v-if="(canAddTask || canAddNote) && canChange" />

      <BaseMenuButton
        v-if="canChange"
        :icon="ScheduleChangeIcon"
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
