import { computed } from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import { refreshSessionOrSignOut } from '@/api/client';
import { eventStreamUrl } from '@/api/eventStream';
import { isNativeApp } from '@/api/platform';
import { useEventStream } from '@/common/composables/useEventStream';
import { useSession } from '@/modules/auth/composables/useSession';
import { invalidationsFor, resyncFilters } from '@/shell/utils/liveUpdates';

/**
 * Keeps everything loaded from the API current. The server announces what
 * changed, never the change itself, and the affected queries reload through
 * the regular endpoints. Signed-in users follow their own stream; everyone
 * else, including whoever shutdown turned away, follows the public one.
 */
export function useLiveUpdates(): void {
  const queryClient = useQueryClient();
  const { isAuthReady, isLoggedIn } = useSession();

  const url = computed(() => {
    if (!isAuthReady.value) return null;
    // TODO: EventSource sends cookies but no Authorization header, so the
    // native apps need a fetch-based stream for the signed-in events. Until
    // then they reload on focus, as they do without a stream.
    if (isNativeApp && isLoggedIn.value) return null;
    return eventStreamUrl(isLoggedIn.value ? '/events' : '/events/public');
  });

  useEventStream(url, {
    onEvent(event) {
      for (const filters of invalidationsFor(event, isLoggedIn.value)) {
        void queryClient.invalidateQueries(filters);
      }
    },
    onOpen(openedAt) {
      void queryClient.invalidateQueries({
        ...resyncFilters(isLoggedIn.value),
        predicate: ({ state }) => state.dataUpdatedAt < openedAt,
      });
    },
    // A signed-in stream is refused once the access token expired, which a
    // refresh renews for as long as the session lasts. Once it is over, this
    // signs out app-wide, which switches to the public stream.
    async beforeReconnect() {
      if (isLoggedIn.value) await refreshSessionOrSignOut();
    },
  });
}
