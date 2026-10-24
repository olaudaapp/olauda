import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EventStreamParser,
  eventStreamUrl,
  openEventStream,
} from './eventStream';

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

describe('EventStreamParser', () => {
  it('yields each message once its blank line arrived', () => {
    const parser = new EventStreamParser();
    expect(parser.push('data: {"a"')).toEqual([]);
    expect(parser.push(':1}\n')).toEqual([]);
    expect(parser.push('\ndata: two\r\n\r\n')).toEqual(['{"a":1}', 'two']);
  });

  it('joins the data lines of one message and skips comments', () => {
    const parser = new EventStreamParser();
    expect(parser.push(':keep-alive\n\ndata:first\ndata: second\n\n')).toEqual([
      'first\nsecond',
    ]);
  });

  it('leaves named events to their own listeners', () => {
    const parser = new EventStreamParser();
    expect(
      parser.push('event: ping\ndata: x\n\nevent: message\ndata: y\n\n'),
    ).toEqual(['y']);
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
      new Response(streamOf('data: 1\n\n:ping\n\n', 'data: 2\n\n'), {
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
