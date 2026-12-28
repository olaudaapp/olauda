import { toValue, type MaybeRefOrGetter } from 'vue';
import { useQueryClient, type QueryKey } from '@tanstack/vue-query';
import { useEventStream } from './useEventStream';

/**
 * Keeps what the page of a link shows current, for signed-in users and
 * visitors alike. The server gives every such link an event stream of its own
 * at `url`, which is `null` once the link stopped working: nothing about it
 * can change anymore.
 */
export function useLinkUpdates(
  queryKey: MaybeRefOrGetter<QueryKey>,
  url: MaybeRefOrGetter<string | null>,
): void {
  const queryClient = useQueryClient();

  function reload(missedBefore = Infinity): Promise<void> {
    return queryClient.invalidateQueries({
      queryKey: toValue(queryKey),
      predicate: ({ state }) => state.dataUpdatedAt < missedBefore,
    });
  }

  // Opened alongside the first load rather than after it.
  useEventStream(url, {
    onEvent: () => void reload(),
    onOpen: (openedAt) => void reload(openedAt),
    // The server refuses the stream of a link that stopped working; what is
    // reloaded then says so and closes it for good.
    beforeReconnect: () => reload(),
  });
}
