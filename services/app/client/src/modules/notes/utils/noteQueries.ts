import { queryOptions, type QueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { NoteListDto } from '@/api/schema';
import { groupKeys } from '@/modules/groups/utils/groupQueries';

/** What the server lists a group's notes by. */
interface NoteListParams {
  personalized: boolean;
  /** Has every excerpt hold the note's whole text, for searching it. */
  fullText: boolean;
}

/** A group's notes sit below its `notes` topic. */
export const noteKeys = {
  all: (groupId: string) => groupKeys.topic(groupId, 'notes'),
  lists: (groupId: string) => [...noteKeys.all(groupId), 'list'] as const,
  list: (groupId: string, params: NoteListParams) =>
    [...noteKeys.lists(groupId), params] as const,
  detail: (groupId: string, noteId: string) =>
    [...noteKeys.all(groupId), 'detail', noteId] as const,
};

export const noteListQuery = (
  groupId: string,
  personalized: boolean,
  { fullText = false } = {},
) =>
  queryOptions({
    queryKey: noteKeys.list(groupId, { personalized, fullText }),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/notes', {
          params: {
            path: { group_id: groupId },
            query: { personalized, fullText },
          },
          signal,
        }),
      ),
  });

export const noteQuery = (groupId: string, noteId: string) =>
  queryOptions({
    queryKey: noteKeys.detail(groupId, noteId),
    queryFn: ({ signal }) =>
      unwrap(
        api.GET('/groups/{group_id}/notes/{id}', {
          params: { path: { group_id: groupId, id: noteId } },
          signal,
        }),
      ),
  });

/** Drops a deleted note from every loaded list, ahead of their reload. */
export function removeCachedNote(
  queryClient: QueryClient,
  groupId: string,
  noteId: string,
): void {
  queryClient.removeQueries({ queryKey: noteKeys.detail(groupId, noteId) });
  queryClient.setQueriesData<NoteListDto>(
    { queryKey: noteKeys.lists(groupId) },
    (list) =>
      list && {
        ...list,
        notes: list.notes.filter((note) => note.id !== noteId),
      },
  );
}
