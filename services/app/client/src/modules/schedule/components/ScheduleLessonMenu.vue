<script setup lang="ts">
import { computed, useTemplateRef } from 'vue';
import { useFloating, offset, flip, shift, autoUpdate } from '@floating-ui/vue';
import { useI18n } from 'vue-i18n';
import { ListTodo, NotebookPen, Pencil } from '@lucide/vue';
import { useIsMobileViewport } from '@/common/composables/useViewport';
import type { MenuAnchor } from '@/common/utils/menuAnchor';
import type { ScheduleLessonMenuAction } from '@/modules/schedule/types';

const props = withDefaults(
  defineProps<{
    open: boolean;
    anchor: MenuAnchor | null;
    title?: string;
    canAddTask: boolean;
    canAddNote: boolean;
    canChange: boolean;
    hasChange?: boolean;
    changeDisabled?: boolean;
  }>(),
  {
    title: undefined,
    hasChange: false,
    changeDisabled: false,
  },
);

const emit = defineEmits<{
  (e: 'action', action: ScheduleLessonMenuAction): void;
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
  return {
    getBoundingClientRect: () => new DOMRect(x, y, 0, 0),
  };
});

const { floatingStyles, isPositioned } = useFloating(anchorElement, menuEl, {
  strategy: 'fixed',
  placement: 'bottom-start',
  whileElementsMounted: autoUpdate,
  transform: false,
  middleware: [
    offset(4),
    flip({
      fallbackPlacements: ['bottom-end', 'top-start', 'top-end'],
    }),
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
