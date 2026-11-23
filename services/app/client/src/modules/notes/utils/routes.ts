import type { RouteLocationNamedRaw } from 'vue-router';

export function noteLibraryRoute(groupId: string): RouteLocationNamedRaw {
  return { name: 'group-notes', params: { groupId } };
}

/** The notes of one course, or in an Abitur group of one course level. */
export function noteShelfRoute(
  groupId: string,
  shelfKey: string,
): RouteLocationNamedRaw {
  return { name: 'group-note-shelf', params: { groupId, shelfKey } };
}

export function noteRoute(
  groupId: string,
  noteId: string,
): RouteLocationNamedRaw {
  return { name: 'group-note', params: { groupId, noteId } };
}
