import { computed } from 'vue';
import { useNow } from '@vueuse/core';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import {
  groupInvitesQuery,
  groupKeys,
} from '@/modules/groups/utils/groupQueries';
import { isActiveInvite, isGroupLink } from '@/modules/groups/utils/invites';

/**
 * The group's invite links that still work: its group link, if it has one, and
 * those for one person each. Only for members who `mayManage` them.
 */
export function useActiveInvites(groupId: string, mayManage: () => boolean) {
  const { t } = useI18n();
  const toast = useToast();
  const confirm = useConfirmModal();
  const queryClient = useQueryClient();
  const now = useNow({ interval: 60_000 });

  const query = useQuery(
    computed(() => ({ ...groupInvitesQuery(groupId), enabled: mayManage() })),
  );
  const active = computed(() =>
    mayManage()
      ? (query.data.value ?? []).filter((invite) =>
          isActiveInvite(invite, now.value),
        )
      : [],
  );

  // Awaited by the mutations, so what they changed is on screen as they end.
  const reload = () =>
    queryClient.invalidateQueries({ queryKey: groupKeys.invites(groupId) });

  const creation = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT('/groups/{group_id}/admin/invites/shared', {
          params: { path: { group_id: groupId } },
        }),
      ),
    onSuccess: reload,
    onError: (error) =>
      toast.error(apiErrorMessage(error, t('groups.errors.new_invite_link'))),
  });

  const deletion = useMutation({
    mutationFn: (ids: string[]) =>
      Promise.all(
        ids.map((id) =>
          unwrap(
            api.DELETE('/groups/{group_id}/admin/invites/{id}', {
              params: { path: { group_id: groupId, id } },
            }),
          ),
        ),
      ),
    // Also after an error, which may have left only some of them deleted.
    onSettled: reload,
    onError: (error) =>
      toast.error(
        apiErrorMessage(error, t('groups.errors.delete_invite_link')),
      ),
  });

  async function createGroupLink() {
    const confirmed = await confirm.ask({
      title: t('groups.invites.confirm_group_link.title'),
      content: t('groups.invites.confirm_group_link.description'),
      submitText: t('groups.actions.create_link'),
    });
    if (confirmed) creation.mutate();
  }

  async function deleteLinks(ids: string[]) {
    const confirmed = await confirm.ask({
      title: t('groups.invites.confirm_delete.title', ids.length),
      content: t('groups.invites.confirm_delete.description', ids.length),
      submitText: t('common.actions.delete'),
      danger: true,
    });
    if (confirmed) deletion.mutate(ids);
  }

  return {
    now,
    groupLink: computed(() => active.value.find(isGroupLink) ?? null),
    personalLinks: computed(() =>
      active.value.filter((invite) => !isGroupLink(invite)),
    ),
    /** Whether there is a group link is not known yet. */
    checking: computed(() => mayManage() && query.isPending.value),
    creating: creation.isPending,
    deletingIds: computed(() =>
      deletion.isPending.value ? (deletion.variables.value ?? []) : [],
    ),
    createGroupLink,
    deleteLinks,
  };
}
