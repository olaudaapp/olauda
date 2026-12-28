<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { Ellipsis, Paperclip, Share, Upload } from '@lucide/vue';

import { useTasks } from '@/modules/tasks/composables/useTasks';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useFileDrop } from '@/modules/tasks/composables/useFileDrop';
import { taskListRoute } from '@/modules/tasks/utils/routes';
import { menuAnchor, type MenuAnchor } from '@/common/utils/menuAnchor';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import type { Attachment, Task, TaskMenuAction } from '@/modules/tasks/types';

import TaskFileInfoModal from '@/modules/tasks/components/TaskFileInfoModal.vue';
import TaskFileMenu from '@/modules/tasks/components/TaskFileMenu.vue';
import TaskCompletions from '@/modules/tasks/components/TaskCompletions.vue';
import TaskDescription from '@/modules/tasks/components/TaskDescription.vue';
import TaskFileGrid from '@/modules/tasks/components/TaskFileGrid.vue';
import TaskMenu from '@/modules/tasks/components/TaskMenu.vue';
import TaskMeta from '@/modules/tasks/components/TaskMeta.vue';
import TaskNote from '@/modules/tasks/components/TaskNote.vue';
import TaskSolution from '@/modules/tasks/components/TaskSolution.vue';
import NoteShelfPreview from '@/modules/notes/components/NoteShelfPreview.vue';

/*
 * The course's latest notes below a task: what an assignment builds on, and for
 * an exam what to study, so an exam shows more of them.
 */
const COURSE_NOTES_SHOWN = { exam: 5, other: 3 } as const;

const props = defineProps<{ embedded?: boolean }>();
const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const groupId = useGroupPageId();
const { timeZoneOf } = useGroups();

const {
  user,
  openedItem: item,
  openedItemError,
  retryOpenedItem,
  marksLoading,
  completionsLoading,
  onMenuAction,
  toggleArchive,
  deleteItem,
  shareItem,
  canStopSharing,
  canEdit,
  canDelete,
  canDeleteFile,
  canManageNotes,
  canAttachFiles,
  editingNoteForId,
  noteEditContent,
  savingNote,
  startEditNote,
  cancelEditNote,
  saveNote,
  deleteNote,
  isChecked,
  toggleCheck,
  completedByOthers,
  isPinned,
  isInArchive,
  fileMenu,
  infoFile,
  closeFileMenu,
  openFileInfo,
  triggerFileUpload,
  triggerFileDrop,
  triggerFileDelete,
  handleFileContextMenu,
} = useTasks();

// Checks and pins decide the controls, so the task waits for them rather
// than flipping its checkbox a moment after it appeared. How many completed it
// takes up a line, which would push down what is already being read.
const isReady = computed(
  () => !!item.value && !marksLoading.value && !completionsLoading.value,
);

const hasNote = computed(
  () =>
    !!item.value &&
    (!!item.value.editorNote || editingNoteForId.value === item.value.id),
);

function goToList() {
  void router.push(taskListRoute(groupId));
}

/**
 * Stepping back keeps the history as it was, and the list where it was left.
 * A task opened from a link has nothing of this app behind it to step back to.
 */
function leave() {
  if (router.options.history.state.back) router.back();
  else goToList();
}

const menuPosition = ref<MenuAnchor | null>(null);

const { handlers: menuTrigger } = useMenuTrigger(
  () => menuPosition.value !== null,
  (event) => {
    menuPosition.value = menuPosition.value ? null : menuAnchor(event);
  },
);

async function onDetailMenuAction(action: TaskMenuAction) {
  const task = item.value;
  if (!task) return;
  menuPosition.value = null;

  // Like leaving a mail for the archive or the bin: the task is done with,
  // so the page it came from takes over.
  if (action === 'archive') {
    void toggleArchive(task);
    if (!props.embedded) leave();
    return;
  }
  if (action === 'delete') {
    if ((await deleteItem(task.id)) && !props.embedded) leave();
    return;
  }
  await onMenuAction(action, task);
}

const fileViewerModal = useFileViewerModal();

// The viewer grows out of the tile it was opened from and shrinks back into
// it, so it has to find that tile again, also after paging to another file.
function fileTile(task: Task, index: number) {
  return document.querySelector<HTMLElement>(
    `[data-task-files="${CSS.escape(task.id)}"] [data-file-index="${index}"]`,
  );
}

function openFile(index: number) {
  const task = item.value;
  if (!task) return;
  fileViewerModal.show(
    task.attachments,
    index,
    (tileIndex) => fileTile(task, tileIndex),
    // The viewer carries no context of its own, so it is handed the same menu
    // the tiles open on a right click, bound to the file it is showing.
    (event, fileIndex) => {
      const file = task.attachments[fileIndex];
      if (file) handleFileContextMenu(event, task, file);
    },
  );
}

function openFileMenu(event: MouseEvent, file: Attachment) {
  if (item.value) handleFileContextMenu(event, item.value, file);
}

watchEffect(() => {
  if (item.value && route.name === 'group-task')
    document.title = `${item.value.title} | Olauda`;
});

// Files dropped anywhere on the task's view are attached to it.
const { isDragOver: isDroppingFiles } = useFileDrop(
  (files) => {
    if (isReady.value && item.value) triggerFileDrop(item.value, files);
  },
  { target: useTemplateRef<HTMLElement>('view'), enabled: canAttachFiles },
);

onMounted(() => {
  if (!props.embedded) window.scrollTo({ top: 0, behavior: 'instant' });
});
</script>

<template>
  <div ref="view" class="relative flex flex-1 flex-col px-4 pt-0 pb-4">
    <!-- The view fills the visible height below the header, so a short task
         still gives files the whole view to land on. It is the only root
         node, not even a comment beside it, so the page transition can swap
         its hooks when it leaves. -->
    <div class="flex w-full max-w-192 flex-1 flex-col mx-auto">
      <BaseDetailHeader
        :embedded="embedded"
        :hide-back="embedded"
        @back="leave"
      >
        <template v-if="isReady && item" #actions>
          <BaseButton
            v-if="canEdit(item)"
            variant="glass"
            :aria-label="t('common.actions.edit')"
            @click="onDetailMenuAction('edit')"
          >
            {{ t('common.actions.edit') }}
          </BaseButton>

          <BaseTooltip
            v-else-if="canAttachFiles"
            :content="t('tasks.actions.add_files')"
            placement="bottom"
          >
            <BaseButton
              variant="glass"
              :aria-label="t('tasks.actions.add_files')"
              :icon="Paperclip"
              @click="onDetailMenuAction('files')"
            />
          </BaseTooltip>

          <BaseTooltip :content="t('tasks.actions.share')" placement="bottom">
            <BaseButton
              variant="glass"
              :aria-label="t('tasks.actions.share')"
              :icon="Share"
              @click="shareItem(item)"
            />
          </BaseTooltip>

          <BaseTooltip :content="t('common.actions.more')" placement="bottom">
            <BaseButton
              variant="glass"
              :aria-label="t('common.actions.more')"
              aria-haspopup="menu"
              :aria-expanded="menuPosition !== null"
              :icon="Ellipsis"
              @pointerdown="menuTrigger.pointerdown"
              @click.stop="menuTrigger.click"
            />
          </BaseTooltip>

          <TaskMenu
            :open="menuPosition !== null"
            :anchor="menuPosition"
            :is-pinned="isPinned(item.id)"
            :is-in-archive="isInArchive(item)"
            :can-attach-files="canAttachFiles"
            :can-add-note="canManageNotes && !item.editorNote"
            :can-stop-sharing="canStopSharing(item)"
            :can-delete="canDelete(item)"
            @action="onDetailMenuAction"
            @close="menuPosition = null"
          />
        </template>
      </BaseDetailHeader>

      <article v-if="isReady && item" class="flex flex-col gap-6">
        <header>
          <div class="flex items-start gap-3 mb-1">
            <BaseCheckbox
              v-if="user"
              class="mt-0.5"
              size="lg"
              :aria-label="t('tasks.fields.completed', { title: item.title })"
              :checked="isChecked(item.id)"
              @change="toggleCheck(item)"
            />
            <h2 class="min-w-0 break-words [overflow-wrap:anywhere]">
              {{ item.title }}
            </h2>
          </div>
          <TaskMeta
            :item="item"
            :time-zone="timeZoneOf(groupId)"
            show-category
            exact-date
          />
          <TaskCompletions
            class="mt-1"
            :others="completedByOthers(item.id)"
            :is-checked="isChecked(item.id)"
          />
        </header>

        <TaskNote
          v-if="hasNote"
          :note="item.editorNote"
          :editing="editingNoteForId === item.id"
          :saving="savingNote"
          :can-edit="canManageNotes"
          :model-value="noteEditContent"
          @update:model-value="noteEditContent = $event"
          @edit-start="startEditNote(item)"
          @edit-cancel="cancelEditNote()"
          @edit-save="saveNote(item.id)"
          @delete="deleteNote(item.id)"
        />

        <TaskDescription
          v-if="item.description"
          class="select-text"
          :description="item.description"
        />

        <TaskFileGrid
          v-if="item.attachments.length"
          :key="item.id"
          :files="item.attachments"
          :item-id="item.id"
          @open-viewer="openFile"
          @context-menu="openFileMenu"
        />

        <TaskSolution
          v-if="
            item.category === 'assignment' &&
            (item.solution || item.canGenerateSolution)
          "
          :group-id="groupId"
          :task-id="item.id"
          :solution="item.solution"
          :can-generate="item.canGenerateSolution"
        />

        <NoteShelfPreview
          class="mt-16"
          :group-id="groupId"
          :subject-id="item.subjectId ?? null"
          :subject-name="item.subjectName"
          :course-id="item.courseId ?? null"
          :limit="
            item.category === 'exam'
              ? COURSE_NOTES_SHOWN.exam
              : COURSE_NOTES_SHOWN.other
          "
        />
      </article>

      <BaseEmptyState
        v-else-if="openedItemError"
        class="flex-1"
        :primary-action="goToList"
        :secondary-action="
          openedItemError === 'failed' ? retryOpenedItem : undefined
        "
      >
        {{
          openedItemError === 'not-found'
            ? t('tasks.not_found.title')
            : t('tasks.errors.load_task')
        }}
        <template #message>{{
          openedItemError === 'not-found'
            ? t('tasks.not_found.description')
            : t('common.errors.check_connection')
        }}</template>
        <template #primary-action-label>{{
          t('tasks.actions.show_all')
        }}</template>
        <template #secondary-action-label>{{
          t('common.actions.refresh')
        }}</template>
      </BaseEmptyState>

      <div v-else class="flex flex-col gap-3" aria-busy="true">
        <BaseSkeleton width="[70%]" height="28px" />
        <BaseSkeleton width="[40%]" height="16px" class="mb-4" />
        <BaseSkeleton width="full" height="16px" />
        <BaseSkeleton width="full" height="16px" />
        <BaseSkeleton width="[60%]" height="16px" />
      </div>
    </div>

    <Transition
      enter-active-class="transition-[opacity,inset] duration-(--duration-focus) ease-(--ease-focus)"
      leave-active-class="transition-[opacity,inset] duration-(--duration-focus) ease-(--ease-focus)"
      enter-from-class="opacity-0 inset-0!"
      leave-to-class="opacity-0 inset-0!"
    >
      <!-- Grows in from the view's edges to keep clear of them. -->
      <div
        v-if="isDroppingFiles && isReady"
        aria-hidden="true"
        class="pointer-events-none absolute inset-1 z-(--z-docked) flex flex-col items-center justify-end rounded-xl outline-2 -outline-offset-2 outline-accent inset-shadow-drop-target"
      >
        <!-- Kept in sight while the task runs on below the screen. -->
        <div
          class="sticky bottom-[calc(var(--tab-bar-height)+--spacing(8))] mb-8 flex items-center gap-2 rounded-full bg-action px-4 py-2 font-semibold text-on-action shadow-input"
        >
          <Upload :size="18" />
          {{ t('tasks.drop_files') }}
        </div>
      </div>
    </Transition>

    <TaskFileMenu
      :visible="fileMenu.visible"
      :x="fileMenu.x"
      :y="fileMenu.y"
      :can-upload="canAttachFiles"
      :can-delete="
        fileMenu.file && fileMenu.item
          ? canDeleteFile(fileMenu.item, fileMenu.file)
          : false
      "
      @upload="triggerFileUpload"
      @info="openFileInfo"
      @delete="triggerFileDelete"
      @cancel="closeFileMenu"
    />

    <TaskFileInfoModal
      :open="!!infoFile"
      :file="infoFile"
      :is-super-admin="user?.role === 'superadmin'"
      @cancel="infoFile = null"
    />
  </div>
</template>
