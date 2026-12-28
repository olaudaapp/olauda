import type { RouteLocationNamedRaw } from 'vue-router';
import api, { unwrap } from '@/api/client';
import { apiErrorCode, apiErrorMessage, isNotFound } from '@/api/errors';
import { queryClient } from '@/api/queryClient';
import i18n from '@/i18n';
import { useSession } from '@/modules/auth/composables/useSession';
import { useOwnJoinRequests } from '@/modules/groups/composables/useOwnJoinRequests';
import { joinRequestKeys } from '@/modules/groups/utils/groupQueries';
import { noteRoute } from '@/modules/notes/utils/routes';
import { taskRoute } from '@/modules/tasks/utils/routes';

/** Without an `error`, the link stopped working, which the page shows itself. */
type JoinResult =
  | { ok: true; groupId: string; opens: RouteLocationNamedRaw }
  | { ok: false; error?: string };

type AllowResult = { ok: true } | { ok: false; error?: string };

/** Allowing someone to join who asked for it, and joining once allowed. */
export function useJoinRequestActions() {
  const { findOwnRequestByToken, forgetOwnRequest } = useOwnJoinRequests();

  const reload = (token: string) =>
    queryClient.invalidateQueries({ queryKey: joinRequestKeys.detail(token) });

  async function allowToJoin(token: string): Promise<AllowResult> {
    try {
      await unwrap(
        api.POST('/join-requests/{token}/allow', {
          params: { path: { token } },
        }),
      );
      return { ok: true };
    } catch (error) {
      if (isNotFound(error)) return { ok: false };
      return {
        ok: false,
        error: apiErrorMessage(error, i18n.global.t('groups.errors.allow')),
      };
    } finally {
      await reload(token);
    }
  }

  /** `opens` is where to go next: what the person was shown, if it is still there. */
  async function joinAsAllowed(token: string): Promise<JoinResult> {
    const secret = findOwnRequestByToken(token)?.secret;
    try {
      const { groupId, taskId, noteId } = await unwrap(
        api.POST('/join-requests/{token}/accept', {
          params: { path: { token } },
          body: { secret },
        }),
      );
      forgetOwnRequest(token);
      await useSession().checkAuthStatus();
      const opens = taskId
        ? taskRoute(groupId, taskId)
        : noteId
          ? noteRoute(groupId, noteId)
          : { name: 'group-home', params: { groupId } };
      return { ok: true, groupId, opens };
    } catch (error) {
      if (apiErrorCode(error) === 'BANNED_FROM_GROUP') {
        return { ok: false, error: i18n.global.t('groups.errors.banned') };
      }
      await reload(token);
      if (isNotFound(error)) return { ok: false };
      return {
        ok: false,
        error: apiErrorMessage(error, i18n.global.t('groups.errors.join')),
      };
    }
  }

  return { allowToJoin, joinAsAllowed };
}
