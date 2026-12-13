<script setup lang="ts">
import { useSplitView } from '@/common/composables/useViewport';
import NoteShelfPage from './NoteShelfPage.vue';
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useGroupCreateContext } from '@/modules/groups/composables/useGroupCreateContext';
import { useGroupPageId } from '@/modules/groups/composables/useGroupPageId';
import type { NotePrefill } from '@/modules/notes/types';
import { useNoteLibrary } from '@/modules/notes/composables/useNoteLibrary';

const split = useSplitView();
const route = useRoute();
const groupId = useGroupPageId();
const library = useNoteLibrary(groupId);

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

useGroupCreateContext({
  note: () => ({
    prefill: prefill.value,
    onScreen:
      split.value ||
      route.name === 'group-notes' ||
      route.name === 'group-note-shelf',
  }),
});
</script>

<template>
  <BasePageStack
    :detail-parent="split ? NoteShelfPage : undefined"
    :root-page="['NoteLibraryPage', 'NoteShelfPage']"
    :pushed-route="['group-note-shelf', 'group-note']"
  />
</template>
