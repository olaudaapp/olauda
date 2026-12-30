import { computed, ref, type Ref } from 'vue';
import { useMutation, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { toastError } from '@/api/toastError';
import { useToast } from '@/common/composables/useToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useInviteModal } from '@/modules/groups/stores/useInviteModal';
import type { AdminGroup } from '@/modules/admin/types';
import {
  adminKeys,
  refreshAfterAction,
} from '@/modules/admin/utils/adminQueries';

export type GroupAction = 'ban' | 'unban' | 'delete';

const BAN_TEXTS = {
  ban: {
    title: 'Ban Group?',
    content: (name: string) =>
      `Only superadmins can open or join “${name}” until you lift the ban. Nothing is deleted.`,
    submitText: 'Ban',
    error: 'Couldn’t ban the group.',
  },
  unban: {
    title: 'Unban Group?',
    content: (name: string) =>
      `The members of “${name}” can open the group again.`,
    submitText: 'Unban',
    error: 'Couldn’t lift the ban.',
  },
};

/** The moderation of one group; banning asks first, deleting asks for its name. */
export function useAdminGroupActions(group: Readonly<Ref<AdminGroup | null>>) {
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const inviteModal = useInviteModal();
  const queryClient = useQueryClient();

  const deleteModalOpen = ref(false);

  /** A link for a superadmin to join with, e.g. to help from inside the group. */
  function invite() {
    if (group.value) inviteModal.open({ groupId: group.value.id });
  }

  const ban = useMutation({
    mutationFn: ({ action, id }: { action: 'ban' | 'unban'; id: string }) => {
      const params = { params: { path: { id } } };
      return unwrap(
        action === 'ban'
          ? api.POST('/admin/groups/{id}/ban', params)
          : api.DELETE('/admin/groups/{id}/ban', params),
      );
    },
    onSuccess: () => refreshAfterAction(queryClient, adminKeys.groups()),
    onError: (error, { action }) => toastError(error, BAN_TEXTS[action].error),
  });

  async function toggleBan() {
    const target = group.value;
    if (!target) return;

    const action = target.bannedAt ? 'unban' : 'ban';
    const { title, content, submitText } = BAN_TEXTS[action];
    const confirmed = await confirmModal.ask({
      title,
      content: content(target.name),
      submitText,
      danger: action === 'ban',
    });
    if (confirmed) ban.mutate({ action, id: target.id });
  }

  const deletion = useMutation({
    mutationFn: (id: string) =>
      unwrap(api.DELETE('/admin/groups/{id}', { params: { path: { id } } })),
    onSuccess: (_, id) => {
      // The page is left, so its group must not load again and show as gone.
      queryClient.removeQueries({ queryKey: adminKeys.group(id) });
      return refreshAfterAction(
        queryClient,
        adminKeys.groups(),
        adminKeys.userDetails(),
        adminKeys.stats(),
        adminKeys.reports(),
      );
    },
  });

  const pendingAction = computed<GroupAction | null>(() => {
    if (ban.isPending.value) return ban.variables.value?.action ?? null;
    if (deletion.isPending.value) return 'delete';
    return null;
  });

  function requestDelete() {
    deleteModalOpen.value = true;
  }

  function cancelDelete() {
    deleteModalOpen.value = false;
  }

  /** Resolves whether the group is gone, so its page can be left. */
  async function confirmDelete(): Promise<boolean> {
    const target = group.value;
    if (!target) return false;

    try {
      await deletion.mutateAsync(target.id);
      deleteModalOpen.value = false;
      // The page is left, so the user no longer sees the group go.
      toast('Group deleted.');
      return true;
    } catch (error) {
      toastError(error, 'Couldn’t delete the group.');
      return false;
    }
  }

  return {
    pendingAction,
    invite,
    toggleBan,
    deleteModalOpen,
    requestDelete,
    cancelDelete,
    confirmDelete,
  };
}
