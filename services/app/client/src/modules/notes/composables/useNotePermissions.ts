import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { storeToRefs } from 'pinia';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useTaskPermissions } from '@/modules/tasks/composables/useTaskPermissions';
import type { Note } from '@/modules/notes/types';

/**
 * What the member may do to the notes of one group. Deleting follows the same
 * rules as for tasks; creating notes and attaching files to them follow
 * `create_notes`. Only the author may edit a note; moderation is delete-only.
 */
export function useNotePermissions(groupId: MaybeRefOrGetter<string>) {
  const { findGroup } = useGroups();
  const { user } = storeToRefs(useUserStore());
  const { canDelete, canDeleteFile } = useTaskPermissions(groupId);

  const group = computed(() => findGroup(toValue(groupId)));

  const canCreate = computed(
    () => group.value?.effectivePermissions.includes('create_notes') ?? false,
  );

  const canEdit = (note: Pick<Note, 'createdBy'>) =>
    group.value?.muted !== true &&
    !!user.value &&
    !!note.createdBy &&
    note.createdBy === user.value.id;

  return {
    canCreate,
    canAttachFiles: canCreate,
    canEdit,
    canDelete,
    canDeleteFile,
  };
}

export type NotePermissions = ReturnType<typeof useNotePermissions>;
