import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { eventStreamUrl } from '@/api/eventStream';
import { useEventStream } from '@/common/composables/useEventStream';
import { useSession } from '@/modules/auth/composables/useSession';
import {
  inviteKeys,
  invitePreviewQuery,
} from '@/modules/groups/utils/groupQueries';
import { invalidationsFor } from '@/shell/utils/liveUpdates';

/**
 * What the invite link `token` leads to, kept current while it is open, for
 * signed-in users and visitors alike: the preview follows its group, and the
 * link shows as no longer working the moment it is revoked, used or expires.
 */
export function useInvitePreview(token: MaybeRefOrGetter<string>) {
  const queryClient = useQueryClient();
  const { isLoggedIn } = useSession();
  const query = useQuery(computed(() => invitePreviewQuery(toValue(token))));

  function reloadPreview(missedBefore = Infinity): Promise<void> {
    return queryClient.invalidateQueries({
      queryKey: inviteKeys.preview(toValue(token)),
      predicate: ({ state }) => state.dataUpdatedAt < missedBefore,
    });
  }

  // Opened alongside the first load rather than after it, and closed once
  // the link no longer works: nothing about it can change anymore.
  const streamUrl = computed(() =>
    query.data.value === null
      ? null
      : eventStreamUrl('/invites/{token}/events', { token: toValue(token) }),
  );

  useEventStream(streamUrl, {
    onEvent(event) {
      for (const filters of invalidationsFor(event, isLoggedIn.value)) {
        void queryClient.invalidateQueries(filters);
      }
    },
    onOpen: (openedAt) => void reloadPreview(openedAt),
    // The server refuses the stream of a link that stopped working; the
    // reloaded preview then says so and closes it for good.
    beforeReconnect: () => reloadPreview(),
  });

  return query;
}
