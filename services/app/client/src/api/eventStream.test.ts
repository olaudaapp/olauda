import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LineSplitter, eventStreamUrl, openEventStream } from './eventStream';

describe('eventStreamUrl', () => {
  it('leads to a stream without parameters as named', () => {
    expect(eventStreamUrl('/events/public')).toBe('/events/public');
  });

  it('fills in and encodes the path parameters', () => {
    expect(eventStreamUrl('/invites/{token}/events', { token: 'a/b c' })).toBe(
      '/invites/a%2Fb%20c/events',
    );
  });
});

describe('LineSplitter', () => {
  it('yields each line once it is complete and skips empty ones', () => {
    const lines = new LineSplitter();
    expect(lines.push('{"a"')).toEqual([]);
    expect(lines.push(':1}\n\n{"b"')).toEqual(['{"a":1}']);
    expect(lines.push(':2}\n')).toEqual(['{"b":2}']);
  });
});

describe('openEventStream', () => {
  function streamOf(...chunks: string[]): ReadableStream<Uint8Array> {
    const encoder = new TextEncoder();
    return new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
      },
    });
  }

  function follow(response: Response) {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    const seen: string[] = [];
    return new Promise<{ seen: string[]; refused: boolean }>((resolve) => {
      openEventStream('/events', {
        onOpen: () => seen.push('open'),
        onMessage: (data) => seen.push(data),
        onEnd: (refused) => resolve({ seen, refused }),
      });
    });
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('passes on each message and tells when the server ended the stream', async () => {
    const result = await follow(
      new Response(streamOf('1\n\n', '2\n'), {
        status: 200,
      }),
    );
    expect(result).toEqual({ seen: ['open', '1', '2'], refused: false });
  });

  it('reports a refused stream without opening it', async () => {
    const result = await follow(new Response(null, { status: 401 }));
    expect(result).toEqual({ seen: [], refused: true });
  });

  describe('while the server keeps it open', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function followOpenStream() {
      let body!: ReadableStreamDefaultController<Uint8Array>;
      vi.stubGlobal('fetch', (_: string, { signal }: RequestInit) => {
        const stream = new ReadableStream<Uint8Array>({
          start: (controller) => {
            body = controller;
          },
        });
        // What `fetch` does to an answer still being read.
        signal!.addEventListener('abort', () => body.error(signal!.reason));
        return Promise.resolve(new Response(stream, { status: 200 }));
      });
      const onEnd = vi.fn();
      const connection = openEventStream('/events', {
        onOpen: vi.fn(),
        onMessage: vi.fn(),
        onEnd,
      });
      const send = (text: string) =>
        body.enqueue(new TextEncoder().encode(text));
      return { onEnd, connection, send };
    }

    it('takes silence for a dead connection, but not an empty line', async () => {
      const { onEnd, send } = followOpenStream();
      await vi.advanceTimersByTimeAsync(39_000);
      send('\n');
      await vi.advanceTimersByTimeAsync(39_000);
      expect(onEnd).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1_000);
      expect(onEnd).toHaveBeenCalledExactlyOnceWith(false);
    });

    it('does not report a stream its caller closed', async () => {
      const { onEnd, connection } = followOpenStream();
      await vi.advanceTimersByTimeAsync(1_000);
      connection.close();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(onEnd).not.toHaveBeenCalled();
    });
  });
});
