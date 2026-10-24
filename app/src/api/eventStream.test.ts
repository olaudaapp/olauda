import { afterEach, describe, expect, it, vi } from 'vitest';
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
});
