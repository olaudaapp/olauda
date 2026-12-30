import {
  computed,
  onScopeDispose,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue';
import { useDocumentVisibility, useOnline } from '@vueuse/core';
import { openEventStream, type EventStreamConnection } from '@/api/eventStream';
import type { Event as LiveEvent } from '@/api/schema';

const RETRY_FIRST_DELAY_MS = 1_000;
const RETRY_MAX_DELAY_MS = 30_000;

export interface EventStreamHandlers {
  onEvent: (event: LiveEvent) => void;
  /**
   * The stream (re)opened at `openedAt`: whatever loaded before may have
   * missed a change, what loads from now on is covered by the stream.
   */
  onOpen: (openedAt: number) => void;
  /** Fixes what made the server refuse the stream before it is opened again. */
  beforeReconnect?: () => Promise<void>;
}

/**
 * Follows the live update stream at `url` while the page is visible, and
 * nothing while `url` is `null`. A hidden tab pauses: it would reload data
 * nobody sees, and catches up through `onOpen` once it shows again.
 */
export function useEventStream(
  url: MaybeRefOrGetter<string | null>,
  { onEvent, onOpen, beforeReconnect }: EventStreamHandlers,
): void {
  const visibility = useDocumentVisibility();
  const target = computed(() =>
    visibility.value === 'visible' ? toValue(url) : null,
  );

  let source: EventStreamConnection | null = null;
  let isDisposed = false;
  let retryDelay = RETRY_FIRST_DELAY_MS;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  function connect(to: string): void {
    disconnect();
    source = openEventStream(to, {
      onOpen() {
        retryDelay = RETRY_FIRST_DELAY_MS;
        onOpen(Date.now());
      },
      onMessage(data) {
        try {
          onEvent(JSON.parse(data) as LiveEvent);
        } catch {
          // A message this version cannot read; the next resync catches up.
        }
      },
      // Only a refusal can need fixing first, such as an expired access
      // token; a dropped connection is opened again as it was. The server
      // ends a signed-in stream when its access token expires, so the next
      // attempt is refused once and fixed then.
      onEnd(refused) {
        scheduleReconnect(refused);
      },
    });
  }

  async function reconnect(refused: boolean): Promise<void> {
    if (refused) {
      try {
        await beforeReconnect?.();
      } catch {
        // Offline or the API restarting: tried again after the next delay.
      }
    }
    if (target.value && !isDisposed) connect(target.value);
  }

  function scheduleReconnect(refused: boolean): void {
    disconnect();
    // Somewhere between half and all of the delay, so the clients a restart
    // cut off do not all come back in the same instant.
    const delay = retryDelay * (0.5 + Math.random() / 2);
    retryTimer = setTimeout(() => void reconnect(refused), delay);
    retryDelay = Math.min(retryDelay * 2, RETRY_MAX_DELAY_MS);
  }

  function disconnect(): void {
    clearTimeout(retryTimer);
    source?.close();
    source = null;
  }

  function restart(): void {
    retryDelay = RETRY_FIRST_DELAY_MS;
    if (target.value) connect(target.value);
    else disconnect();
  }

  watch(target, restart, { immediate: true });
  // The delay has grown while there was no connection, and a stream from
  // before can be dead without having noticed.
  watch(useOnline(), (isOnline) => {
    if (isOnline) restart();
  });
  onScopeDispose(() => {
    isDisposed = true;
    disconnect();
  });
}
