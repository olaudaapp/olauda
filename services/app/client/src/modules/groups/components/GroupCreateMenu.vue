<script setup lang="ts">
import { computed, watch, type Component } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { FileUp, ListTodo, Megaphone, NotebookPen, Plus } from '@lucide/vue';
import { useFloatingMenu } from '@/common/composables/useFloatingMenu';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import {
  useIsMobileViewport,
  useIsSidebarViewport,
} from '@/common/composables/useViewport';
import { useAnnouncementFormModal } from '@/modules/announcements/stores/useAnnouncementFormModal';
import { useGroupCreateContextHost } from '@/modules/groups/composables/useGroupCreateContext';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useNoteDraft } from '@/modules/notes/composables/useNoteDraft';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import { useTaskFormModal } from '@/modules/tasks/stores/useTaskFormModal';
import AppPageActions from '@/shell/components/AppPageActions.vue';
import AppSidebarButton from '@/shell/components/AppSidebarButton.vue';
import { PROMINENT_ICON_CLASSES } from '@/shell/composables/usePageActions';

interface CreateAction {
  id: 'task' | 'note' | 'upload-note' | 'announcement';
  label: string;
  icon: Component;
  disabled?: boolean;
  run: () => void;
}

const props = withDefaults(
  defineProps<{
    /** Targets a specific group; defaults to the current context group. */
    groupId?: string | null;
    /** Renders as a sidebar button instead of a page action. */
    sidebar?: boolean;
    expanded?: boolean;
  }>(),
  {
    groupId: undefined,
    sidebar: false,
    expanded: true,
  },
);

const { t } = useI18n();
const route = useRoute();
const { contextGroupId, findGroup } = useGroups();
const targetGroupId = computed(() => props.groupId ?? contextGroupId.value);
const isMobile = useIsMobileViewport();
const hasSidebar = useIsSidebarViewport();
const createContext = useGroupCreateContextHost();

const taskFormModal = useTaskFormModal();
const noteFormModal = useNoteFormModal();
const announcementFormModal = useAnnouncementFormModal();
const { busy: uploadingNotes, uploadNotes } = useNoteDraft(
  () => targetGroupId.value ?? '',
);

const { isOpen, triggerRef, menuComponentRef, menuStyles, toggle, close } =
  useFloatingMenu({
    placement: computed(() =>
      props.sidebar
        ? 'right-start'
        : hasSidebar.value
          ? 'bottom-end'
          : 'top-end',
    ),
    offset: 8,
  });

function openNewTask() {
  const id = targetGroupId.value;
  if (!id) return;
  close();
  const defaults = createContext.value?.task?.();
  taskFormModal.openNew(id, {
    category: defaults?.category,
    prefill: defaults?.prefill,
    local: true,
    confirm: !defaults?.onScreen,
  });
}

function openNewNote() {
  const id = targetGroupId.value;
  if (!id) return;
  close();
  const defaults = createContext.value?.note?.();
  noteFormModal.openNew(id, {
    prefill: defaults?.prefill,
    local: true,
    confirm: !defaults?.onScreen,
  });
}

function startUploadNotes() {
  if (!targetGroupId.value) return;
  close();
  const defaults = createContext.value?.note?.();
  void uploadNotes({
    prefill: defaults?.prefill,
    confirm: !defaults?.onScreen,
  });
}

function openNewAnnouncement() {
  const id = targetGroupId.value;
  if (!id) return;
  close();
  announcementFormModal.openFor(id, { local: true, confirm: true });
}

const permissions = computed(
  () => new Set(findGroup(targetGroupId.value)?.effectivePermissions ?? []),
);

const actions = computed<CreateAction[]>(() => {
  const list: CreateAction[] = [];
  if (permissions.value.has('create_items')) {
    list.push({
      id: 'task',
      label: t('tasks.actions.create'),
      icon: ListTodo,
      run: openNewTask,
    });
  }
  if (permissions.value.has('create_notes')) {
    list.push(
      {
        id: 'note',
        label: t('notes.actions.create'),
        icon: NotebookPen,
        run: openNewNote,
      },
      {
        id: 'upload-note',
        label: t('notes.actions.upload_notes'),
        icon: FileUp,
        disabled: uploadingNotes.value,
        run: startUploadNotes,
      },
    );
  }
  if (permissions.value.has('manage_announcements')) {
    list.push({
      id: 'announcement',
      label: t('announcements.actions.create'),
      icon: Megaphone,
      run: openNewAnnouncement,
    });
  }
  return list;
});

const singleAction = computed(() =>
  actions.value.length === 1 ? actions.value[0] : null,
);
const buttonLabel = computed(
  () => singleAction.value?.label ?? t('common.actions.add'),
);

const { handlers: menuTrigger } = useMenuTrigger(isOpen, toggle);

function onPointerDown(event: PointerEvent) {
  if (!singleAction.value) menuTrigger.pointerdown(event);
}

function onClick(event: MouseEvent) {
  if (singleAction.value) {
    singleAction.value.run();
    return;
  }
  menuTrigger.click(event);
}

watch(
  () => route.fullPath,
  () => close(),
);
watch(
  () => actions.value.length,
  (count) => {
    if (count <= 1) close();
  },
);
</script>

<template>
  <div
    v-if="sidebar && actions.length > 0"
    ref="triggerRef"
    class="flex flex-col w-full"
  >
    <AppSidebarButton
      :label="buttonLabel"
      :expanded="expanded"
      :icon="Plus"
      :page="false"
      :tooltip-disabled="isOpen"
      :aria-haspopup="singleAction ? undefined : 'menu'"
      :aria-expanded="singleAction ? undefined : isOpen"
      @pointerdown="onPointerDown"
      @click="onClick"
    />
  </div>

  <AppPageActions
    v-else-if="!sidebar && actions.length > 0"
    v-slot="{ docked, size }"
    trailing
  >
    <BaseTooltip
      :content="buttonLabel"
      :placement="docked ? 'top' : 'bottom'"
      :disabled="isOpen"
    >
      <div ref="triggerRef" class="inline-flex">
        <BaseButton
          :variant="docked ? 'glass' : 'action'"
          :size="size"
          :aria-label="buttonLabel"
          :aria-haspopup="singleAction ? undefined : 'menu'"
          :aria-expanded="singleAction ? undefined : isOpen"
          :icon="Plus"
          :icon-classes="PROMINENT_ICON_CLASSES[size]"
          @pointerdown="onPointerDown"
          @click="onClick"
        />
      </div>
    </BaseTooltip>
  </AppPageActions>

  <Teleport
    v-if="!singleAction && actions.length > 0"
    to="body"
    :disabled="isMobile"
  >
    <BaseMenu
      ref="menuComponentRef"
      :open="isOpen"
      :title="t('common.actions.add')"
      :class="!isMobile ? 'fixed! min-w-45' : ''"
      :style="!isMobile ? menuStyles : undefined"
      @close="close"
    >
      <BaseMenuButton
        v-for="action in actions"
        :key="action.id"
        :icon="action.icon"
        :disabled="action.disabled"
        @click="action.run()"
      >
        {{ action.label }}
      </BaseMenuButton>
    </BaseMenu>
  </Teleport>
</template>
