import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import { queryClient } from '@/api/queryClient';
import i18n from '@/i18n';
import { useSession } from '@/modules/auth/composables/useSession';
import { groupKeys, inviteKeys } from '@/modules/groups/utils/groupQueries';

type CreateResult = { ok: true; token: string } | { ok: false; error: string };

/** Without an `error`, the link stopped working, which the page shows itself. */
type AcceptResult =
  | { ok: true; groupId: string; alreadyMember: boolean }
  | { ok: false; error?: string };

/** Creating an invite link, and accepting one someone shared. */
export function useInvite() {
  async function createInvite(
    groupId: string,
    fallbackError = i18n.global.t('groups.errors.new_invite_link'),
  ): Promise<CreateResult> {
    try {
      const { token } = await unwrap(
        api.POST('/groups/{group_id}/invites', {
          params: { path: { group_id: groupId } },
        }),
      );
      void queryClient.invalidateQueries({
        queryKey: groupKeys.invites(groupId),
      });
      return { ok: true, token };
    } catch (error: unknown) {
      return {
        ok: false,
        error: apiErrorMessage(error, fallbackError),
      };
    }
  }

  async function acceptInvite(token: string): Promise<AcceptResult> {
    try {
      const { groupId, alreadyMember } = await unwrap(
        api.POST('/invites/{token}/accept', { params: { path: { token } } }),
      );
      if (!alreadyMember) await useSession().checkAuthStatus();
      return { ok: true, groupId, alreadyMember };
    } catch (error: unknown) {
      switch (apiErrorCode(error)) {
        case 'INVALID_INVITE':
          queryClient.setQueryData(inviteKeys.preview(token), null);
          return { ok: false };
        case 'BANNED_FROM_GROUP':
          return { ok: false, error: i18n.global.t('groups.errors.banned') };
        default:
          return {
            ok: false,
            error: apiErrorMessage(error, i18n.global.t('groups.errors.join')),
          };
      }
    }
  }

  return { createInvite, acceptInvite };
}
