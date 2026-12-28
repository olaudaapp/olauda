import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { useShareLink } from '@/common/composables/useShareLink';
import { useToast } from '@/common/composables/useToast';
import { newLinkToken } from '@/common/utils/linkToken';
import { useGroups } from '@/modules/groups/composables/useGroups';
import type { ShareTarget } from '@/modules/shares/types';
import { contentRoute, shareRoute } from '@/modules/shares/utils/routes';
import {
  endableSharesQuery,
  shareKeys,
} from '@/modules/shares/utils/shareQueries';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

const SHARES_PATH = {
  task: '/groups/{group_id}/items/{id}/shares',
  note: '/groups/{group_id}/notes/{id}/shares',
} as const;

/** Sharing a group's tasks and notes with people outside it. */
export function useSharing(groupId: string) {
  const { t } = useI18n();
  const toast = useToast();
  const confirmModal = useConfirmModal();
  const queryClient = useQueryClient();
  const { findGroup } = useGroups();
  const { absoluteUrl } = useAbsoluteUrl();
  const { shareLink } = useShareLink();

  const { data: endable } = useQuery(endableSharesQuery(groupId));
  const endableIds = computed(
    () =>
      new Set([
        ...(endable.value?.taskIds ?? []),
        ...(endable.value?.noteIds ?? []),
      ]),
  );

  const canStopSharing = ({ id }: Pick<ShareTarget, 'id'>) =>
    endableIds.value.has(id);

  const ending = useMutation({
    mutationFn: ({ kind, id }: ShareTarget) =>
      unwrap(
        api.DELETE(SHARES_PATH[kind], {
          params: { path: { group_id: groupId, id } },
        }),
      ),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: shareKeys.endable(groupId) }),
  });

  function openToOthers({ kind, id }: ShareTarget, token: string) {
    return unwrap(
      api.POST(SHARES_PATH[kind], {
        params: { path: { group_id: groupId, id } },
        body: { token },
      }),
    );
  }

  function withdraw(token: string) {
    return unwrap(
      api.DELETE('/groups/{group_id}/shares/{token}', {
        params: { path: { group_id: groupId, token } },
      }),
    );
  }

  /**
   * Every link is one of its own. Without the right to share outside the
   * group it is the plain address, which only members can open.
   */
  async function share(target: ShareTarget): Promise<void> {
    const mayShareOutside =
      findGroup(groupId)?.effectivePermissions.includes('share_outside');
    if (!mayShareOutside) {
      await shareLink(absoluteUrl(contentRoute(groupId, target)));
      return;
    }

    const token = newLinkToken();
    // The share sheet opens only right after the tap, so the link goes out
    // while the server learns of it.
    const opening = openToOthers(target, token).then(
      () => null,
      (error: unknown) => ({ error }),
    );
    const isSent = await shareLink(
      absoluteUrl(shareRoute(groupId, target, token)),
    );
    const failure = await opening;

    if (!isSent) {
      // Nobody has the link, so it expires unused if this fails.
      if (!failure) await withdraw(token).catch(() => undefined);
    } else if (failure) {
      toast.error(apiErrorMessage(failure.error, t('shares.errors.share')));
    }
    void queryClient.invalidateQueries({
      queryKey: shareKeys.endable(groupId),
    });
  }

  async function stopSharing(target: ShareTarget): Promise<void> {
    const isConfirmed = await confirmModal.ask({
      title: t('shares.confirm_stop_sharing.title'),
      content: t('shares.confirm_stop_sharing.description'),
      submitText: t('shares.actions.stop_sharing'),
    });
    if (!isConfirmed) return;

    try {
      await ending.mutateAsync(target);
      toast(t('shares.success.stop_sharing'));
    } catch (error) {
      toast.error(apiErrorMessage(error, t('shares.errors.stop_sharing')));
    }
  }

  return { canStopSharing, share, stopSharing };
}
