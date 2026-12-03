import { computed } from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import { refreshSessionOrSignOut } from '@/api/client';
import { eventStreamUrl } from '@/api/eventStream';
import { useEventStream } from '@/common/composables/useEventStream';
import { useSession } from '@/modules/auth/composables/useSession';
import { accessStatusKey } from '@/modules/auth/utils/sessionQueries';

// Loaded lazily so the entry chunk does not pull in every module's query
// definitions (admin, tasks, groups, announcements) just to wait for events.
let liveUpdatesModule: Promise<
  typeof import('@/shell/utils/liveUpdates')
> | null = null;
const loadLiveUpdates = () =>
  (liveUpdatesModule ??= import('@/shell/utils/liveUpdates'));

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
    return eventStreamUrl(isLoggedIn.value ? '/events' : '/events/public');
  });

  useEventStream(url, {
    onEvent(event) {
      const signedIn = isLoggedIn.value;
      void loadLiveUpdates().then(({ invalidationsFor }) => {
        for (const filters of invalidationsFor(event, signedIn)) {
          void queryClient.invalidateQueries(filters);
        }
      });
    },
    onOpen(openedAt) {
      void queryClient.invalidateQueries({
        ...(isLoggedIn.value ? {} : { queryKey: accessStatusKey }),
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
