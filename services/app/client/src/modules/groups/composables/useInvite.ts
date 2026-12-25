import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage } from '@/api/errors';
import { queryClient } from '@/api/queryClient';
import i18n from '@/i18n';
import { useSession } from '@/modules/auth/composables/useSession';
import { inviteKeys } from '@/modules/groups/utils/groupQueries';

/** Without an `error`, the link stopped working, which the page shows itself. */
type AcceptResult =
  | { ok: true; groupId: string; alreadyMember: boolean }
  | { ok: false; error?: string };

/** Accepting an invite link someone shared. */
export function useInvite() {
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

  return { acceptInvite };
}
