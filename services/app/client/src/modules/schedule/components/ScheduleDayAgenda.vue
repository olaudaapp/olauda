<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import TaskCard from '@/modules/tasks/components/TaskCard.vue';
import TaskDialogs from '@/modules/tasks/components/TaskDialogs.vue';
import NoteRow from '@/modules/notes/components/NoteRow.vue';
import { provideTasks } from '@/modules/tasks/composables/useTasks';
import type { DayTask } from '@/modules/schedule/utils/dayItems';
import type { NoteSummary } from '@/modules/notes/types';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';

defineProps<{
  heading: string;
  tasks: readonly DayTask[];
  notes: readonly NoteSummary[];
  loading: boolean;
  taskError: boolean;
  noteError: boolean;
}>();
defineEmits<{ retryTasks: []; retryNotes: [] }>();
const groupId = useGroupPageId();
const { t } = useI18n();
const {
  user,
  openMenuId,
  onMenuAction,
  archiveItem,
  canStopSharing,
  canDelete,
  canAttachFiles,
  isChecked,
  toggleCheck,
  completedByOthers,
  isPinned,
  triggerFileDrop,
} = provideTasks({
  tab: 'all',
  type: '',
  showOldEntries: false,
  allCourses: false,
  subject: '',
  hideChecked: false,
});
</script>

<template>
  <div class="flex flex-1 flex-col gap-6 p-4">
    <h2>{{ heading }}</h2>
    <div v-if="loading" class="flex flex-col gap-3" aria-busy="true">
      <BaseSkeleton width="full" height="56px" />
      <BaseSkeleton width="full" height="56px" />
    </div>
    <BaseEmptyState
      v-else-if="!taskError && !noteError && !tasks.length && !notes.length"
      class="flex-1"
    >
      {{ t('schedule.day.empty') }}
    </BaseEmptyState>
    <template v-else>
      <BaseSection
        v-if="tasks.length || taskError"
        :title="t('tasks.list.title')"
      >
        <BaseLoadError v-if="taskError" @retry="$emit('retryTasks')">{{
          t('tasks.errors.load')
        }}</BaseLoadError>
        <div class="relative isolate row-bleed">
          <template v-for="({ task, archived }, index) in tasks" :key="task.id">
            <div v-if="index" class="separator-task"></div>
            <TaskCard
              :item="task"
              show-category
              hide-due-date
              :list-query="archived ? { archived: 'true' } : undefined"
              :is-archive-view="archived"
              :is-checked="isChecked(task.id)"
              :completed-by-others="completedByOthers(task.id)"
              :is-pinned="isPinned(task.id)"
              :is-menu-open="openMenuId === task.id"
              :can-check="!!user"
              :can-attach-files="canAttachFiles"
              :can-stop-sharing="canStopSharing(task)"
              :can-delete="canDelete(task)"
              @toggle-check="toggleCheck(task)"
              @swipe="archiveItem(task, archived)"
              @menu-action="(action) => onMenuAction(action, task, archived)"
              @open-menu="openMenuId = task.id"
              @close-menu="openMenuId = null"
              @file-drop="(files) => triggerFileDrop(task, files)"
            />
          </template>
        </div>
      </BaseSection>
      <BaseSection
        v-if="notes.length || noteError"
        :title="t('notes.library.title')"
      >
        <BaseLoadError v-if="noteError" @retry="$emit('retryNotes')">{{
          t('notes.errors.load')
        }}</BaseLoadError>
        <div class="row-bleed">
          <template v-for="(note, index) in notes" :key="note.id">
            <div v-if="index" class="separator-row"></div>
            <NoteRow :note="note" :group-id="groupId" show-subject />
          </template>
        </div>
      </BaseSection>
    </template>
    <TaskDialogs />
  </div>
</template>
