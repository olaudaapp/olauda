<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { Plus } from '@lucide/vue';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import AppPageActions from '@/shell/components/AppPageActions.vue';
import { PROMINENT_ICON_CLASSES } from '@/shell/composables/usePageActions';
import type { NotePrefill } from '@/modules/notes/types';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';
import { useNotePermissions } from '@/modules/notes/composables/useNotePermissions';
import { useNoteFormModal } from '@/modules/notes/stores/useNoteFormModal';

const { t } = useI18n();
const route = useRoute();
const groupId = useGroupPageId();
const { canCreate } = useNotePermissions(groupId);
const library = useNoteLibrary(groupId);
const noteFormModal = useNoteFormModal();

/*
 * A note added from a shelf belongs on it, and one added while reading a
 * note most likely continues it: same course, same topic. From the library
 * itself, the form picks the lesson that is on.
 */
const prefill = computed<NotePrefill>(() => {
  if (route.name === 'group-note-shelf') {
    const shelf = library.findShelf(String(route.params.shelfKey));
    return shelf ? library.prefillFor(shelf) : {};
  }
  if (route.name === 'group-note') {
    const note = library.notes.value.find(
      ({ id }) => id === route.params.noteId,
    );
    if (!note?.subjectId) return {};
    return {
      subjectId: note.subjectId,
      courseId: note.courseId ?? undefined,
      topic: note.topic ?? undefined,
    };
  }
  return {};
});

function openCreateForm() {
  noteFormModal.openNew(groupId, { local: true, prefill: prefill.value });
}
</script>

<template>
  <!-- Stays in place from the library into a shelf or an opened note. -->
  <AppPageActions v-if="canCreate" v-slot="{ docked, size }" trailing>
    <BaseTooltip
      :content="t('notes.actions.create')"
      :shortcut="['alt', 'm']"
      :placement="docked ? 'top' : 'bottom'"
    >
      <BaseButton
        :variant="docked ? 'glass' : 'action'"
        :size="size"
        :aria-label="t('notes.form.new')"
        :icon="Plus"
        :icon-classes="PROMINENT_ICON_CLASSES[size]"
        @click="openCreateForm"
      />
    </BaseTooltip>
  </AppPageActions>

  <BasePageStack
    :root-page="['NoteLibraryPage', 'NoteShelfPage']"
    :pushed-route="['group-note-shelf', 'group-note']"
  />
</template>
