<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watchEffect } from 'vue';
import { onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import { I18nT, useI18n } from 'vue-i18n';
import { Ellipsis, Paperclip, Share } from '@lucide/vue';
import { storeToRefs } from 'pinia';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { formatDate } from '@/common/utils/formatDate';
import { menuAnchor, type MenuAnchor } from '@/common/utils/menuAnchor';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import { groupMemberRoute } from '@/modules/groups/utils/routes';
import TaskDescription from '@/modules/tasks/components/TaskDescription.vue';
import TaskFileGrid from '@/modules/tasks/components/TaskFileGrid.vue';
import TaskFileInfoModal from '@/modules/tasks/components/TaskFileInfoModal.vue';
import TaskFileMenu from '@/modules/tasks/components/TaskFileMenu.vue';
import TaskInfoModal from '@/modules/tasks/components/TaskInfoModal.vue';
import TaskReportModal from '@/modules/tasks/components/TaskReportModal.vue';
import { useFileDrop } from '@/modules/tasks/composables/useFileDrop';
import { useFileViewerModal } from '@/modules/tasks/stores/useFileViewerModal';
import type { Attachment } from '@/modules/tasks/types';
import NoteLessonLink from '@/modules/notes/components/NoteLessonLink.vue';
import NoteMenu from '@/modules/notes/components/NoteMenu.vue';
import { useNoteActions } from '@/modules/notes/composables/useNoteActions';
import { useNoteFileUpload } from '@/modules/notes/composables/useNoteFileUpload';
import { useNoteFiles } from '@/modules/notes/composables/useNoteFiles';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useOpenedNote } from '@/modules/notes/composables/useOpenedNote';
import { useShelfLabels } from '@/modules/notes/composables/useShelfLabels';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';
import type { Note, NoteMenuAction } from '@/modules/notes/types';
import { noteLibraryRoute, noteShelfRoute } from '@/modules/notes/utils/routes';

const props = defineProps<{ embeddedId?: string }>();
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const groupId = useGroupPageId();
const { user } = storeToRefs(useUserStore());

// Followed only while the page is shown, not as it leaves for another route.
const noteId = ref(props.embeddedId ?? String(route.params.noteId));
onBeforeRouteUpdate((to) => {
  if (!props.embeddedId && to.params.noteId)
    noteId.value = String(to.params.noteId);
});

const { note, error, retry } = useOpenedNote(groupId, noteId);
const permissions = useNotePermissions(groupId);
const { canAttachFiles, canEdit, canDelete, canDeleteFile } = permissions;
const {
  deleteNote,
  canStopSharing,
  shareNote,
  stopSharingNote,
  reportTarget,
  reportCategory,
  reportReason,
  startReport,
  cancelReport,
  sendReport,
} = useNoteActions(groupId);
const files = useNoteFiles(useNoteFileUpload(groupId), permissions);
const library = useNoteLibrary(groupId);
const { shelfName } = useShelfLabels();
const noteFormModal = useNoteFormModal();

const shelf = computed(() => note.value && library.shelfOf(note.value));

function goToLibrary() {
  void router.push(noteLibraryRoute(groupId));
}

/**
 * Stepping back keeps the history as it was, and the list where it was left.
 * A note opened from a link has nothing of this app behind it to step back to.
 */
function leave() {
  if (router.options.history.state.back) router.back();
  else goToLibrary();
}

const menuPosition = ref<MenuAnchor | null>(null);
const { handlers: menuTrigger } = useMenuTrigger(
  () => menuPosition.value !== null,
  (event) => {
    menuPosition.value = menuPosition.value ? null : menuAnchor(event);
  },
);

const infoNote = ref<Note | null>(null);

async function onMenuAction(action: NoteMenuAction) {
  const shown = note.value;
  menuPosition.value = null;
  if (!shown) return;
  switch (action) {
    case 'files':
      return files.pickFiles(shown);
    case 'stopSharing':
      return stopSharingNote(shown.id);
    case 'info':
      infoNote.value = shown;
      return;
    case 'report':
      return startReport(shown.id);
    case 'delete':
      if ((await deleteNote(shown.id)) && !props.embeddedId) leave();
  }
}

function editNote() {
  if (note.value) noteFormModal.openEdit(groupId, note.value);
}

const fileViewerModal = useFileViewerModal();

// The viewer grows out of the tile it was opened from and shrinks back into
// it, so it has to find that tile again, also after paging to another file.
function fileTile(shown: Note, index: number) {
  return document.querySelector<HTMLElement>(
    `[data-task-files="${CSS.escape(shown.id)}"] [data-file-index="${index}"]`,
  );
}

function openFile(index: number) {
  const shown = note.value;
  if (!shown) return;
  fileViewerModal.show(
    shown.attachments,
    index,
    (tileIndex) => fileTile(shown, tileIndex),
    (event, fileIndex) => {
      const file = shown.attachments[fileIndex];
      if (file) files.openFileMenu(event, shown, file);
    },
  );
}

function openFileMenu(event: MouseEvent, file: Attachment) {
  if (note.value) files.openFileMenu(event, note.value, file);
}

watchEffect(() => {
  if (note.value && route.name === 'group-note') {
    document.title = `${note.value.title} | Olauda`;
  }
});

// Files dropped anywhere on the note's view are attached to it.
const { isDragOver: isDroppingFiles } = useFileDrop(
  (dropped) => {
    if (note.value) files.addFiles(note.value, dropped);
  },
  { target: useTemplateRef<HTMLElement>('view'), enabled: canAttachFiles },
);

onMounted(() => {
  if (!props.embeddedId) window.scrollTo({ top: 0, behavior: 'instant' });
});
</script>

<template>
  <div ref="view" class="relative page-body">
    <div class="page-column">
      <BaseDetailHeader
        :embedded="!!embeddedId"
        :hide-back="!!embeddedId"
        @back="leave"
      >
        <template v-if="note" #actions>
          <BaseButton v-if="canEdit(note)" variant="glass" @click="editNote">
            {{ t('common.actions.edit') }}
          </BaseButton>

          <BaseIconButton
            v-else-if="canAttachFiles"
            :label="t('tasks.actions.add_files')"
            variant="glass"
            :icon="Paperclip"
            @click="files.pickFiles(note)"
          />

          <BaseIconButton
            :label="t('tasks.actions.share')"
            variant="glass"
            :icon="Share"
            @click="shareNote(note.id)"
          />

          <BaseIconButton
            :label="t('common.actions.more')"
            variant="glass"
            aria-haspopup="menu"
            :aria-expanded="menuPosition !== null"
            :icon="Ellipsis"
            @pointerdown="menuTrigger.pointerdown"
            @click.stop="menuTrigger.click"
          />

          <NoteMenu
            :open="menuPosition !== null"
            :anchor="menuPosition"
            :can-attach-files="canAttachFiles && canEdit(note)"
            :can-stop-sharing="canStopSharing(note)"
            :can-delete="canDelete(note)"
            @action="onMenuAction"
            @close="menuPosition = null"
          />
        </template>
      </BaseDetailHeader>

      <article v-if="note" class="flex flex-col gap-6">
        <header class="flex flex-col gap-2">
          <!-- The shelf the note sits on, one step up from here. -->
          <RouterLink
            v-if="shelf"
            :to="noteShelfRoute(groupId, shelf)"
            class="self-start rounded-md hover-brighten"
          >
            {{ shelfName(shelf) }}
          </RouterLink>
          <h2 class="min-w-0 wrap-anywhere">
            {{ note.title }}
          </h2>
          <div
            class="flex flex-wrap items-center gap-x-2 gap-y-1 type-secondary"
          >
            <span
              v-if="note.topic"
              class="rounded-md bg-ghost-hover px-1.5 py-px text-xs font-semibold"
            >
              {{ note.topic }}
            </span>
            <i18n-t scope="global" keypath="notes.added_by" tag="span">
              <template #name>
                <BaseLink
                  v-if="note.createdBy && note.createdByName"
                  inline
                  :to="groupMemberRoute(groupId, note.createdBy)"
                  >{{ note.createdByName }}</BaseLink
                >
                <template v-else>{{ t('common.unknown') }}</template>
              </template>
              <template #date>{{ formatDate(note.createdAt) }}</template>
            </i18n-t>
          </div>
        </header>

        <NoteLessonLink
          v-if="note.lessonDate"
          :group-id="groupId"
          :lesson-id="note.lessonId ?? null"
          :date="note.lessonDate"
        />

        <TaskDescription
          v-if="note.content"
          class="select-text"
          :description="note.content"
        />

        <TaskFileGrid
          v-if="note.attachments.length"
          :key="note.id"
          :files="note.attachments"
          :item-id="note.id"
          @open-viewer="openFile"
          @context-menu="openFileMenu"
        />
      </article>

      <BaseEmptyState
        v-else-if="error"
        :message="
          error === 'not-found'
            ? t('notes.not_found.description')
            : t('common.errors.check_connection')
        "
        :primary-label="t('notes.actions.show_all')"
        :secondary-label="t('common.actions.refresh')"
        class="flex-1"
        :primary-action="goToLibrary"
        :secondary-action="error === 'failed' ? retry : undefined"
      >
        {{
          error === 'not-found'
            ? t('notes.not_found.title')
            : t('notes.errors.load_note')
        }}
      </BaseEmptyState>

      <div v-else class="flex flex-col gap-3" aria-busy="true">
        <BaseSkeleton width="[30%]" height="16px" />
        <BaseSkeleton width="[70%]" height="28px" />
        <BaseSkeleton width="[40%]" height="16px" class="mb-4" />
        <BaseSkeleton width="full" height="16px" />
        <BaseSkeleton width="full" height="16px" />
        <BaseSkeleton width="[60%]" height="16px" />
      </div>
    </div>

    <BaseDropOverlay
      :active="isDroppingFiles && !!note"
      :label="t('tasks.drop_files')"
    />

    <TaskFileMenu
      :visible="files.fileMenu.visible"
      :x="files.fileMenu.x"
      :y="files.fileMenu.y"
      :can-upload="canAttachFiles"
      :can-delete="
        files.fileMenu.file && files.fileMenu.note
          ? canDeleteFile(files.fileMenu.note, files.fileMenu.file)
          : false
      "
      @upload="files.pickFiles()"
      @info="files.openFileInfo()"
      @delete="files.deleteFile"
      @cancel="files.closeFileMenu"
    />

    <TaskFileInfoModal
      :open="!!files.infoFile.value"
      :file="files.infoFile.value"
      :is-super-admin="user?.role === 'superadmin'"
      @cancel="files.infoFile.value = null"
    />

    <TaskReportModal
      v-model:category="reportCategory"
      v-model:reason="reportReason"
      :open="reportTarget !== null"
      :title="t('notes.report.title')"
      :action-text="t('notes.actions.report_note')"
      @confirm="sendReport"
      @cancel="cancelReport"
    />

    <TaskInfoModal
      :open="!!infoNote"
      :item="infoNote"
      :title="t('notes.info.title')"
      :is-super-admin="user?.role === 'superadmin'"
      @cancel="infoNote = null"
    />
  </div>
</template>
