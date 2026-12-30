import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, type EffectScope } from 'vue';
import type { EventStreamCallbacks } from '@/api/eventStream';
import { useEventStream } from './useEventStream';

const { browser, openEventStream } = vi.hoisted(() => ({
  browser: {} as {
    visibility: { value: DocumentVisibilityState };
    isOnline: { value: boolean };
  },
  openEventStream: vi.fn(),
}));
vi.mock('@/api/eventStream', () => ({ openEventStream }));
vi.mock('@vueuse/core', () => ({
  useDocumentVisibility: () => browser.visibility,
  useOnline: () => browser.isOnline,
}));

/** Longer than any delay before the stream is opened again. */
const LONG_ENOUGH_MS = 60_000;

let scope: EffectScope;
let streams: { callbacks: EventStreamCallbacks; close: () => void }[];

beforeEach(() => {
  vi.useFakeTimers();
  browser.visibility = ref<DocumentVisibilityState>('visible');
  browser.isOnline = ref(true);
  streams = [];
  openEventStream.mockImplementation(
    (_: string, callbacks: EventStreamCallbacks) => {
      const stream = { callbacks, close: vi.fn() };
      streams.push(stream);
      return stream;
    },
  );
  scope = effectScope();
  scope.run(() =>
    useEventStream('/events', { onEvent: vi.fn(), onOpen: vi.fn() }),
  );
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});

async function setOnline(isOnline: boolean) {
  browser.isOnline.value = isOnline;
  await nextTick();
}

/** Lets every attempt so far fail, so the next one is far off. */
async function loseConnection() {
  await setOnline(false);
  for (let attempt = 0; attempt < 6; attempt++) {
    streams.at(-1)!.callbacks.onEnd(false);
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);
  }
  streams.at(-1)!.callbacks.onEnd(false);
}

describe('useEventStream', () => {
  it('opens a stream again that ended, a little later each time', async () => {
    streams[0]!.callbacks.onEnd(false);
    expect(streams).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(streams).toHaveLength(2);
  });

  it('opens at once when the connection is back', async () => {
    await loseConnection();
    const attempts = streams.length;

    await setOnline(true);
    expect(streams).toHaveLength(attempts + 1);

    // Nothing is left of the attempt that was waiting.
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);
    expect(streams).toHaveLength(attempts + 1);
  });

  it('starts over with short delays once the connection is back', async () => {
    await loseConnection();
    await setOnline(true);
    const attempts = streams.length;

    streams.at(-1)!.callbacks.onEnd(false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(streams).toHaveLength(attempts + 1);
  });

  it('replaces a stream from before, which may be dead without showing it', async () => {
    await setOnline(false);
    await setOnline(true);

    expect(streams).toHaveLength(2);
    expect(streams[0]!.close).toHaveBeenCalled();
  });

  it('stays closed in a hidden tab whatever the connection does', async () => {
    browser.visibility.value = 'hidden';
    await nextTick();
    await setOnline(false);
    await setOnline(true);
    await vi.advanceTimersByTimeAsync(LONG_ENOUGH_MS);

    expect(streams).toHaveLength(1);
    expect(streams[0]!.close).toHaveBeenCalled();
  });
});
