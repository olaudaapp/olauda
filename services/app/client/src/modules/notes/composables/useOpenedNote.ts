import { computed, type Ref } from 'vue';
import { useQuery } from '@tanstack/vue-query';
import type { Note } from '@/modules/notes/types';
import { noteQuery } from '@/modules/notes/utils/noteQueries';
import { isNotFound } from '@/api/errors';

export type OpenedNoteError = 'not-found' | 'failed';

/** The note a page shows in full, with its text and files. */
export function useOpenedNote(groupId: string, noteId: Readonly<Ref<string>>) {
  const query = useQuery(computed(() => noteQuery(groupId, noteId.value)));

  // Someone else may have deleted the note while it was open: once its
  // reload finds it gone, the copy seen before must not stay on screen.
  const isGone = computed(() => isNotFound(query.error.value));

  const note = computed<Note | null>(() =>
    isGone.value ? null : (query.data.value ?? null),
  );

  const error = computed<OpenedNoteError | null>(() => {
    if (query.isFetching.value) return null;
    if (isGone.value) return 'not-found';
    return !note.value && query.isError.value ? 'failed' : null;
  });

  async function retry(): Promise<void> {
    await query.refetch();
  }

  return { note, error, retry };
}
