import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';
import { useLoadErrorToast } from '@/common/composables/useLoadErrorToast';
import { useGroupPageId } from './useGroupPageId';
import { useGroups } from './useGroups';
import type { GroupInviteLog } from '@/modules/groups/types';
import {
  groupInvitesQuery,
  groupKeys,
} from '@/modules/groups/utils/groupQueries';

/** The group's invite links, used, revoked and still open. */
export function useGroupInvites() {
  const groupId = useGroupPageId();
  const { t } = useI18n();
  const toast = useToast();
  const confirm = useConfirmModal();
  const queryClient = useQueryClient();
  const { checkPermission } = useGroups();

  const canModerate = computed(() => checkPermission('moderate_members'));
  const query = useQuery(
    computed(() => ({
      ...groupInvitesQuery(groupId),
      enabled: canModerate.value,
    })),
  );
  const invites = computed<GroupInviteLog[]>(() => query.data.value ?? []);

  useLoadErrorToast(query, (error) =>
    apiErrorMessage(error, t('groups.errors.load_invites')),
  );

  const revoke = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        api.DELETE('/groups/{group_id}/admin/invites/{id}', {
          params: { path: { group_id: groupId, id } },
        }),
      ),
    onError: (error) =>
      toast.error(apiErrorMessage(error, t('groups.errors.revoke'))),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: groupKeys.topic(groupId, 'members'),
      }),
  });

  async function revokeInvite(id: string) {
    const confirmed = await confirm.ask({
      title: t('groups.invites.confirm_revoke.title'),
      content: t('groups.invites.confirm_revoke.description'),
      submitText: t('groups.actions.revoke'),
      danger: true,
    });
    if (confirmed) revoke.mutate(id);
  }

  return {
    invites,
    loadingInvites: computed(() => canModerate.value && query.isPending.value),
    invitesLoadFailed: query.isLoadingError,
    loadInvites: () => void query.refetch(),
    revokingId: computed(() =>
      revoke.isPending.value ? revoke.variables.value : null,
    ),
    revokeInvite,
  };
}
