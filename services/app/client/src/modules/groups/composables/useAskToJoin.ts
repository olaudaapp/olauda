import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import api, { unwrap } from '@/api/client';
import { apiErrorMessage } from '@/api/errors';
import { useAbsoluteUrl } from '@/common/composables/useAbsoluteUrl';
import { useShareLink } from '@/common/composables/useShareLink';
import { useToast } from '@/common/composables/useToast';
import { newLinkToken } from '@/common/utils/linkToken';
import type { SupportedLocale } from '@/i18n';
import { useOwnJoinRequests } from '@/modules/groups/composables/useOwnJoinRequests';
import {
  joinRequestRoute,
  type OwnJoinRequest,
} from '@/modules/groups/utils/joinRequests';

interface AskedGroup {
  id: string;
  name: string;
}

/** Asking for an invite: the person sends the link to the group's chat themselves. */
export function useAskToJoin() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const { absoluteUrl } = useAbsoluteUrl();
  const { shareLink } = useShareLink();
  const { findOwnRequest, saveOwnRequest } = useOwnJoinRequests();

  const isAsking = ref(false);

  function sendLink(groupName: string, token: string): Promise<boolean> {
    return shareLink(absoluteUrl(joinRequestRoute(token)), {
      text: t('groups.join_request.message', { group: groupName }),
      copied: t('groups.success.copy_join_request'),
    });
  }

  function register(
    { token, secret }: OwnJoinRequest,
    shareToken: string,
  ): Promise<unknown> {
    return unwrap(
      api.POST('/join-requests', {
        body: {
          token,
          secret,
          shareToken,
          language: locale.value as SupportedLocale,
        },
      }),
    );
  }

  /**
   * Makes a request for the group a share link showed something of, and sends
   * its link. Asking again sends the same link, so a member allows it once
   * wherever they see it.
   */
  async function askToJoin(
    group: AskedGroup,
    shareToken: string,
  ): Promise<void> {
    if (isAsking.value) return;
    isAsking.value = true;
    const earlier = findOwnRequest(group.id);
    const request = earlier ?? {
      groupId: group.id,
      token: newLinkToken(),
      secret: newLinkToken(),
      isSent: false,
      createdAt: Date.now(),
    };
    try {
      // The share sheet opens only right after the tap, so the link goes out
      // while the server learns of it. Kept from then on, as the browser may
      // drop this page while the person is in the chat.
      const registering = earlier
        ? Promise.resolve(null)
        : register(request, shareToken).then(
            () => {
              saveOwnRequest(request);
              return null;
            },
            (error: unknown) => ({ error }),
          );
      const isSent = await sendLink(group.name, request.token);
      const failure = await registering;
      if (!isSent) return;
      if (failure) {
        toast.error(
          apiErrorMessage(failure.error, t('groups.errors.ask_for_invite')),
        );
      } else {
        saveOwnRequest({ ...request, isSent: true });
      }
    } finally {
      isAsking.value = false;
    }
  }

  return { isAsking, askToJoin, sendLink };
}
