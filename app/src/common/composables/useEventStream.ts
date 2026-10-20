import {
  computed,
  onScopeDispose,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue';
import { useDocumentVisibility } from '@vueuse/core';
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
 * Follows the server-sent events at `url` while the page is visible, and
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

  let source: EventSource | null = null;
  let retryDelay = RETRY_FIRST_DELAY_MS;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  function connect(to: string): void {
    disconnect();
    const stream = new EventSource(to, { withCredentials: true });
    stream.onopen = () => {
      retryDelay = RETRY_FIRST_DELAY_MS;
      onOpen(Date.now());
    };
    stream.onmessage = ({ data }: MessageEvent<string>) => {
      try {
        onEvent(JSON.parse(data) as LiveEvent);
      } catch {
        // A message this version cannot read; the next resync catches up.
      }
    };
    // The browser retries a dropped connection by itself. It gives up only
    // when the server refused the stream, which `beforeReconnect` may fix.
    stream.onerror = () => {
      if (stream.readyState === EventSource.CLOSED) scheduleReconnect();
    };
    source = stream;
  }

  async function reconnect(): Promise<void> {
    try {
      await beforeReconnect?.();
    } catch {
      // Offline or the API restarting: tried again after the next delay.
    }
    if (target.value) connect(target.value);
  }

  function scheduleReconnect(): void {
    disconnect();
    retryTimer = setTimeout(() => void reconnect(), retryDelay);
    retryDelay = Math.min(retryDelay * 2, RETRY_MAX_DELAY_MS);
  }

  function disconnect(): void {
    clearTimeout(retryTimer);
    source?.close();
    source = null;
  }

  watch(
    target,
    (to) => {
      retryDelay = RETRY_FIRST_DELAY_MS;
      if (to) connect(to);
      else disconnect();
    },
    { immediate: true },
  );
  onScopeDispose(disconnect);
}
