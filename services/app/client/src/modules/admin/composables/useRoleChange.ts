import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { toastError } from '@/api/toastError';
import { ROLE_LABELS } from '@/modules/groups/utils/roles';
import type { MemberRole } from '@/modules/admin/types';
import {
  adminKeys,
  refreshAfterAction,
} from '@/modules/admin/utils/adminQueries';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

/** Someone in a group, as both their page and the group's page know them. */
export interface RoleHolder {
  userId: string;
  groupId: string;
  groupName: string;
  email: string;
  role: MemberRole;
  muted: boolean;
  assignableRoles: MemberRole[];
}

/** By rank, as a menu lists them. */
const MEMBER_ROLES: readonly MemberRole[] = [
  'owner',
  'admin',
  'moderator',
  'user',
];

/** Gives members of any group another role. */
export function useRoleChange() {
  const { t } = useI18n();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ holder, role }: { holder: RoleHolder; role: MemberRole }) =>
      unwrap(
        api.PATCH('/admin/users/{id}/groups/{group_id}/role', {
          params: { path: { id: holder.userId, group_id: holder.groupId } },
          body: { role },
        }),
      ),
    // Handing a group over also changes the previous owner, and the roles on
    // offer follow the new role, so the server stays the source.
    onSuccess: () =>
      refreshAfterAction(
        queryClient,
        adminKeys.userDetails(),
        adminKeys.groups(),
      ),
    onError: (error) => toastError(error, 'Couldn’t change the role.'),
  });

  const roleOptions = ({ role, assignableRoles }: RoleHolder) =>
    MEMBER_ROLES.filter(
      (value) => value === role || assignableRoles.includes(value),
    ).map((value) => ({ value, label: t(ROLE_LABELS[value]) }));

  async function changeRole(holder: RoleHolder, role: MemberRole) {
    if (role === holder.role) return;

    const { email, groupName, muted } = holder;
    if (role === 'owner') {
      const confirmed = await confirmModal.ask({
        title: 'Transfer Ownership?',
        content: `${email} becomes the owner of “${groupName}”. The owner until now stays as an admin.`,
        submitText: 'Transfer',
      });
      if (!confirmed) return;
    } else if (muted && role !== 'user') {
      // Only members with the user role can be muted, so the server lifts the
      // mute along with any promotion.
      const confirmed = await confirmModal.ask({
        title: 'Change Role of a Muted Member?',
        content: `${email} is muted in “${groupName}”. The new role lifts the mute.`,
        submitText: 'Change Role',
      });
      if (!confirmed) return;
    }

    mutation.mutate({ holder, role });
  }

  const changing = computed(() =>
    mutation.isPending.value ? mutation.variables.value?.holder : undefined,
  );

  return {
    roleOptions,
    changeRole,
    isChanging: ({ userId, groupId }: RoleHolder) =>
      changing.value?.userId === userId && changing.value.groupId === groupId,
  };
}
