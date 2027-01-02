<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';

import { FilesIcon, MoreIcon, PrivateIcon, ShareIcon } from '@/common/icons';
import { useTasks } from '@/modules/tasks/composables/useTasks';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useFileDrop } from '@/modules/tasks/composables/useFileDrop';
import { taskListRoute } from '@/modules/tasks/utils/routes';
import { menuAnchor, type MenuAnchor } from '@/common/utils/menuAnchor';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { useStepBack } from '@/common/composables/useStepBack';
import type { TaskMenuAction } from '@/modules/tasks/types';

import TaskCompletions from '@/modules/tasks/components/TaskCompletions.vue';
import TaskDescription from '@/modules/tasks/components/TaskDescription.vue';
import TaskFileDialogs from '@/modules/tasks/components/TaskFileDialogs.vue';
import TaskFileGrid from '@/modules/tasks/components/TaskFileGrid.vue';
import TaskMenu from '@/modules/tasks/components/TaskMenu.vue';
import TaskMeta from '@/modules/tasks/components/TaskMeta.vue';
import TaskNote from '@/modules/tasks/components/TaskNote.vue';
import TaskSolution from '@/modules/tasks/components/TaskSolution.vue';
import NoteShelfExam from '@/modules/notes/components/NoteShelfExam.vue';
import NoteShelfPreview from '@/modules/notes/components/NoteShelfPreview.vue';

/** The course's latest notes, which an assignment builds on. */
const COURSE_NOTES_SHOWN = 3;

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
  files,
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

const leave = useStepBack(() => taskListRoute(groupId));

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

watchEffect(() => {
  if (item.value && route.name === 'group-task')
    document.title = `${item.value.title} | Olauda`;
});

// Files dropped anywhere on the task's view are attached to it.
const { isDragOver: isDroppingFiles } = useFileDrop(
  (dropped) => {
    if (isReady.value && item.value) files.addFiles(item.value, dropped);
  },
  { target: useTemplateRef<HTMLElement>('view'), enabled: canAttachFiles },
);

onMounted(() => {
  if (!props.embedded) window.scrollTo({ top: 0, behavior: 'instant' });
});
</script>

<template>
  <div ref="view" class="relative page-body">
    <!-- The view fills the visible height below the header, so a short task
         still gives files the whole view to land on. It is the only root
         node, not even a comment beside it, so the page transition can swap
         its hooks when it leaves. -->
    <div class="page-column">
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

          <BaseIconButton
            v-else-if="canAttachFiles"
            :label="t('tasks.actions.add_files')"
            variant="glass"
            :icon="FilesIcon"
            @click="onDetailMenuAction('files')"
          />

          <BaseIconButton
            v-if="!item.private"
            :label="t('tasks.actions.share')"
            variant="glass"
            :icon="ShareIcon"
            @click="shareItem(item)"
          />

          <BaseIconButton
            :label="t('common.actions.more')"
            variant="glass"
            aria-haspopup="menu"
            :aria-expanded="menuPosition !== null"
            :icon="MoreIcon"
            @pointerdown="menuTrigger.pointerdown"
            @click.stop="menuTrigger.click"
          />

          <TaskMenu
            :open="menuPosition !== null"
            :anchor="menuPosition"
            :is-pinned="isPinned(item.id)"
            :is-in-archive="isInArchive(item)"
            :is-private="item.private"
            :can-attach-files="canAttachFiles"
            :can-add-note="canManageNotes && !item.editorNote && !item.private"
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
            <h2 class="min-w-0 wrap-anywhere">
              {{ item.title }}
            </h2>
          </div>
          <TaskMeta
            :item="item"
            :time-zone="timeZoneOf(groupId)"
            show-category
            exact-date
          />
          <!-- The icon is narrower than its box, so it is pulled to the edge the
               text above starts at. -->
          <p
            v-if="item.private"
            class="mt-1 flex items-center gap-1.5 text-on-ghost-muted"
          >
            <PrivateIcon
              :size="16"
              class="-mx-0.5 shrink-0"
              aria-hidden="true"
            />
            {{ t('tasks.private') }}
          </p>
          <TaskCompletions
            v-else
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
          @open-viewer="(index) => files.openFile(item!, index)"
          @context-menu="
            (event, file) => files.openFileMenu(event, item!, file)
          "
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

        <NoteShelfExam
          v-if="item.category === 'exam'"
          class="mt-16"
          :group-id="groupId"
          :exam="item"
        />
        <NoteShelfPreview
          v-else
          class="mt-16"
          :group-id="groupId"
          :subject-id="item.subjectId ?? null"
          :subject-name="item.subjectName"
          :course-id="item.courseId ?? null"
          :limit="COURSE_NOTES_SHOWN"
        />
      </article>

      <BaseEmptyState
        v-else-if="openedItemError"
        :message="
          openedItemError === 'not-found'
            ? t('tasks.not_found.description')
            : t('common.errors.check_connection')
        "
        :primary-label="t('tasks.actions.show_all')"
        :secondary-label="t('common.actions.refresh')"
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
      </BaseEmptyState>

      <div v-else class="flex flex-col gap-3" aria-busy="true">
        <BaseSkeleton width="[70%]" height="28px" />
        <BaseSkeleton width="[40%]" height="16px" class="mb-4" />
        <BaseSkeleton width="full" height="16px" />
        <BaseSkeleton width="full" height="16px" />
        <BaseSkeleton width="[60%]" height="16px" />
      </div>
    </div>

    <BaseDropOverlay
      :active="isDroppingFiles && isReady"
      :label="t('tasks.drop_files')"
    />

    <TaskFileDialogs
      :files="files"
      :can-attach-files="canAttachFiles"
      :can-delete-file="canDeleteFile"
    />
  </div>
</template>
