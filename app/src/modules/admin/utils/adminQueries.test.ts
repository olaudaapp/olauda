import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  environmentManager,
  focusManager,
  QueryClient,
  useInfiniteQuery,
} from '@tanstack/vue-query';
import { effectScope } from 'vue';
import { adminKeys, eventLogQuery, serverMetricsQuery } from './adminQueries';

const { GET } = vi.hoisted(() => ({ GET: vi.fn() }));

vi.mock('@/api/client', () => ({
  default: { GET },
  unwrap: (pending: Promise<unknown>) => pending,
}));

let client: QueryClient;

beforeEach(() => {
  GET.mockReset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe('the server metrics', () => {
  it('keeps every sample as a timestamp and a value, gaps included', async () => {
    GET.mockResolvedValue({
      start: 0,
      end: 120,
      cpuCores: 2,
      cpu: [
        [0, 12.5],
        [60, null],
      ],
      networkIn: [[0, 1024]],
      networkOut: [],
    });

    const metrics = await client.fetchQuery(serverMetricsQuery('1h'));

    expect(GET).toHaveBeenCalledWith(
      '/admin/server-metrics',
      expect.objectContaining({ params: { query: { range: '1h' } } }),
    );
    expect(metrics.cpu).toEqual([
      [0, 12.5],
      [60, null],
    ]);
    expect(metrics.networkIn).toEqual([[0, 1024]]);
  });
});

describe('the event log', () => {
  it('asks for each next page with the cursor of the one before', async () => {
    GET.mockResolvedValueOnce({ items: [], nextCursor: 'page-2', total: 3 });
    GET.mockResolvedValueOnce({ items: [], nextCursor: null });

    const log = await client.fetchInfiniteQuery({
      ...eventLogQuery({ order: 'desc' }),
      pages: 3,
    });

    expect(GET).toHaveBeenCalledTimes(2);
    expect(GET.mock.calls[0]?.[1]).toMatchObject({
      params: { query: { order: 'desc', cursor: undefined } },
    });
    expect(GET.mock.calls[1]?.[1]).toMatchObject({
      params: { query: { order: 'desc', cursor: 'page-2' } },
    });
    expect(log.pages).toHaveLength(2);
  });
});

describe('the event log', () => {
  const filter = { order: 'desc' as const };
  const page = (cursor?: string) => ({
    items: [],
    nextCursor: cursor,
    total: 0,
  });

  /** Mounts the log as `useEventLog` does, until the returned stop is called. */
  function mountLog() {
    const scope = effectScope();
    scope.run(() => useInfiniteQuery(() => eventLogQuery(filter), client));
    return () => scope.stop();
  }

  it('refreshes its newest page on invalidation, but not once scrolled', async () => {
    GET.mockResolvedValue(page('next'));
    const stop = mountLog();
    await vi.waitFor(() =>
      expect(client.getQueryData(eventLogQuery(filter).queryKey)).toBeDefined(),
    );

    await client.invalidateQueries({ queryKey: adminKeys.events() });
    expect(GET).toHaveBeenCalledTimes(2);

    client.setQueryData(eventLogQuery(filter).queryKey, {
      pages: [page('next'), page()],
      pageParams: [undefined, 'next'],
    });
    await client.invalidateQueries({ queryKey: adminKeys.events() });
    expect(GET).toHaveBeenCalledTimes(2);

    stop();
  });

  it('polls its newest page while it is shown', async () => {
    // Node has no window, which TanStack Query takes for a server: no timers.
    environmentManager.setIsServer(() => false);
    vi.useFakeTimers();
    focusManager.setFocused(true);
    try {
      GET.mockResolvedValue(page());
      const stop = mountLog();
      await vi.advanceTimersByTimeAsync(0);
      expect(GET).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(15_000);
      expect(GET).toHaveBeenCalledTimes(2);

      stop();
    } finally {
      focusManager.setFocused(undefined);
      vi.useRealTimers();
      environmentManager.setIsServer(() => typeof window === 'undefined');
    }
  });
});
