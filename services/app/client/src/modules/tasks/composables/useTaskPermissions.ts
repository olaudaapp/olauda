import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { storeToRefs } from 'pinia';
import { useGroups } from '@/modules/groups/composables/useGroups';
import { useUserStore } from '@/modules/account/stores/useUserStore';
import type { Attachment, Task } from '@/modules/tasks/types';
import type { PermissionKey } from '@/modules/groups/types';

type OwnedBy = { createdBy?: string | null };

/**
 * Mirrors the server's rules for the tasks of one group, so the UI only offers
 * what the server accepts. Own tasks stay editable and deletable whatever the
 * group's matrix says, unless the user is muted; owners and superadmins arrive
 * with every permission.
 */
export function useTaskPermissions(groupId: MaybeRefOrGetter<string>) {
  const { findGroup } = useGroups();
  const { user } = storeToRefs(useUserStore());

  const group = computed(() => findGroup(toValue(groupId)));

  const permissions = computed(
    () => new Set<PermissionKey>(group.value?.effectivePermissions ?? []),
  );

  const can = (permission: PermissionKey) => permissions.value.has(permission);

  const isOwn = ({ createdBy }: OwnedBy) =>
    !!user.value && !!createdBy && createdBy === user.value.id;

  const mayChangeOwn = (owned: OwnedBy) =>
    group.value?.muted !== true && isOwn(owned);

  const canCreate = computed(() => can('create_items'));
  const canAttachFiles = canCreate;
  const canManageNotes = computed(() => can('manage_notes'));

  const canEdit = (item: Pick<Task, 'createdBy'>) =>
    mayChangeOwn(item) || can('edit_other_content');

  const canDelete = (item: Pick<Task, 'createdBy'>) =>
    mayChangeOwn(item) || can('delete_other_content');

  const canDeleteFile = (
    item: Pick<Task, 'createdBy'>,
    file: Pick<Attachment, 'createdBy'>,
  ) => mayChangeOwn(item) || mayChangeOwn(file) || can('delete_other_content');

  const isOnlyTheirs = ({
    attachments,
    editorNote,
    editors,
  }: Pick<Task, 'attachments' | 'editorNote' | 'editors'>) =>
    !editorNote &&
    attachments.every(isOwn) &&
    editors.every(({ id }) => id === user.value?.id);

  /**
   * Whether the member may share their private task with the group, or take one
   * back from it. The latter only while nobody else has added to it, so that a
   * switch forgotten in the form can be set right, but nobody's file is hidden
   * from them.
   */
  const canChangePrivacy = (item: Task) =>
    mayChangeOwn(item) && (item.private ? canCreate.value : isOnlyTheirs(item));

  return {
    canCreate,
    canAttachFiles,
    canManageNotes,
    canEdit,
    canDelete,
    canDeleteFile,
    canChangePrivacy,
  };
}

export type TaskPermissions = ReturnType<typeof useTaskPermissions>;
