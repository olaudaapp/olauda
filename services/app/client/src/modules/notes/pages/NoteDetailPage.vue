<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watchEffect } from 'vue';
import { onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import { I18nT, useI18n } from 'vue-i18n';
import { Ellipsis, Paperclip, Share, Upload } from '@lucide/vue';
import { storeToRefs } from 'pinia';
import { useMenuTrigger } from '@/common/composables/useMenuTrigger';
import { formatDate } from '@/common/utils/formatDate';
import { menuAnchor, type MenuAnchor } from '@/common/utils/menuAnchor';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { courseLabel } from '@/modules/courses/utils/subjectLabels';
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
const i18n = useI18n();
const t = i18n.t.bind(i18n);
const te = i18n.te.bind(i18n);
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
  shareNote,
  reportTarget,
  reportCategory,
  reportReason,
  startReport,
  cancelReport,
  sendReport,
} = useNoteActions(groupId);
const files = useNoteFiles(useNoteFileUpload(groupId), permissions);
const library = useNoteLibrary(groupId);
const { shelfTitle, shelfSubtitle } = useShelfLabels();
const noteFormModal = useNoteFormModal();

const shelf = computed(() => {
  if (!note.value) return undefined;
  return library.findShelf(library.shelfKeyFor(note.value));
});

/** The note's own course where its shelf gathers several. */
const courseName = computed(() =>
  note.value?.courseName && note.value.courseType
    ? courseLabel(note.value.courseName, t, te)
    : null,
);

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
  <div ref="view" class="relative flex flex-1 flex-col px-4 pt-0 pb-4">
    <div class="mx-auto flex w-full max-w-192 flex-1 flex-col">
      <BaseDetailHeader
        :embedded="!!embeddedId"
        :hide-back="!!embeddedId"
        @back="leave"
      >
        <template v-if="note" #actions>
          <BaseButton v-if="canEdit(note)" variant="glass" @click="editNote">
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
              @click="files.pickFiles(note)"
            />
          </BaseTooltip>

          <BaseTooltip :content="t('tasks.actions.share')" placement="bottom">
            <BaseButton
              variant="glass"
              :aria-label="t('tasks.actions.share')"
              :icon="Share"
              @click="shareNote(note.id)"
            />
          </BaseTooltip>

          <BaseTooltip :content="t('common.actions.more')" placement="bottom">
            <BaseButton
              variant="glass"
              :aria-label="t('common.actions.more')"
              :icon="Ellipsis"
              @pointerdown="menuTrigger.pointerdown"
              @click.stop="menuTrigger.click"
            />
          </BaseTooltip>

          <NoteMenu
            :open="menuPosition !== null"
            :anchor="menuPosition"
            :can-attach-files="canAttachFiles && canEdit(note)"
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
            :to="noteShelfRoute(groupId, shelf.key)"
            class="self-start rounded-md text-on-ghost-muted outline-none hover:text-on-ghost focus-visible:shadow-focus-ring"
          >
            {{
              [shelfTitle(shelf), shelfSubtitle(shelf)]
                .filter(Boolean)
                .join(' ')
            }}
            <template v-if="courseName"> · {{ courseName }}</template>
          </RouterLink>
          <h2 class="min-w-0 break-words [overflow-wrap:anywhere]">
            {{ note.title }}
          </h2>
          <div
            class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-ghost-muted"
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
        class="flex-1"
        :primary-action="goToLibrary"
        :secondary-action="error === 'failed' ? retry : undefined"
      >
        {{
          error === 'not-found'
            ? t('notes.not_found.title')
            : t('notes.errors.load_note')
        }}
        <template #message>{{
          error === 'not-found'
            ? t('notes.not_found.description')
            : t('common.errors.check_connection')
        }}</template>
        <template #primary-action-label>{{
          t('notes.actions.show_all')
        }}</template>
        <template #secondary-action-label>{{
          t('common.actions.refresh')
        }}</template>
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

    <Transition
      enter-active-class="transition-[opacity,inset] duration-(--duration-focus) ease-(--ease-focus)"
      leave-active-class="transition-[opacity,inset] duration-(--duration-focus) ease-(--ease-focus)"
      enter-from-class="opacity-0 inset-0!"
      leave-to-class="opacity-0 inset-0!"
    >
      <!-- Grows in from the view's edges to keep clear of them. -->
      <div
        v-if="isDroppingFiles && note"
        aria-hidden="true"
        class="pointer-events-none absolute inset-1 z-(--z-docked) flex flex-col items-center justify-end rounded-xl outline-2 -outline-offset-2 outline-accent inset-shadow-drop-target"
      >
        <div
          class="sticky bottom-[calc(var(--tab-bar-height)+--spacing(8))] mb-8 flex items-center gap-2 rounded-full bg-action px-4 py-2 font-semibold text-on-action shadow-input"
        >
          <Upload :size="18" />
          {{ t('tasks.drop_files') }}
        </div>
      </div>
    </Transition>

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
