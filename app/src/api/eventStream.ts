import { API_BASE_URL } from './client';
import { isNativeApp } from './platform';
import type { paths } from './schema';

/** The API paths that answer with server-sent events. */
export type EventStreamPath = {
  [P in keyof paths]: paths[P] extends {
    get: {
      responses: { 200: { content: { 'text/event-stream': unknown } } };
    };
  }
    ? P
    : never;
}[keyof paths];

type PathParams<P extends EventStreamPath> = NonNullable<
  paths[P]['get']['parameters']['path']
>;

/** The parameters of a stream's path, if it has any. */
type PathArgs<P extends EventStreamPath> = [PathParams<P>] extends [never]
  ? []
  : [params: PathParams<P>];

/**
 * Where to open an event stream. `EventSource` cannot go through the typed
 * client, so its URL is built from the same paths, checked against the API.
 */
export function eventStreamUrl<P extends EventStreamPath>(
  path: P,
  ...[params]: PathArgs<P>
): string {
  const values: Record<string, string> = params ?? {};
  const filled = path.replace(/\{(\w+)\}/g, (_, name: string) =>
    encodeURIComponent(values[name] ?? ''),
  );
  return `${API_BASE_URL}${filled}`;
}

export interface EventStreamCallbacks {
  onOpen: () => void;
  onMessage: (data: string) => void;
  /**
   * The stream dropped. `closed` says it will not come back by itself: the
   * server refused it or ended it, and opening it again is the caller's.
   */
  onError: (closed: boolean) => void;
}

export interface EventStreamConnection {
  close: () => void;
}

/**
 * Opens the stream at `url`. The web app uses `EventSource`, which sends the
 * session cookie. The native apps have no cookie but an access token, which
 * `EventSource` cannot send, so they read the stream with `fetch`.
 */
export function openEventStream(
  url: string,
  callbacks: EventStreamCallbacks,
): EventStreamConnection {
  if (isNativeApp) return openWithToken(url, callbacks);

  const source = new EventSource(url, { withCredentials: true });
  source.onopen = () => callbacks.onOpen();
  source.onmessage = ({ data }: MessageEvent<string>) =>
    callbacks.onMessage(data);
  source.onerror = () =>
    callbacks.onError(source.readyState === EventSource.CLOSED);
  return { close: () => source.close() };
}

function openWithToken(
  url: string,
  callbacks: EventStreamCallbacks,
): EventStreamConnection {
  const abort = new AbortController();

  void (async () => {
    try {
      const { nativeAccessToken } = await import('./nativeSession');
      const token = await nativeAccessToken();
      const response = await fetch(url, {
        headers: {
          accept: 'text/event-stream',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        signal: abort.signal,
      });
      if (!response.ok || !response.body) {
        callbacks.onError(true);
        return;
      }
      callbacks.onOpen();

      const parser = new EventStreamParser();
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const data of parser.push(value)) callbacks.onMessage(data);
      }
      // The server ends a signed-in stream when its access token expires.
      callbacks.onError(true);
    } catch {
      if (!abort.signal.aborted) callbacks.onError(true);
    }
  })();

  return { close: () => abort.abort() };
}

/**
 * Splits server-sent events (WHATWG HTML, "Server-sent events") into the data
 * of each message, from text that arrives in arbitrary pieces. Only unnamed
 * messages count, as for `EventSource.onmessage`; comments keep the
 * connection alive and are skipped.
 */
export class EventStreamParser {
  private buffer = '';
  private data: string[] = [];
  private named = false;

  push(chunk: string): string[] {
    this.buffer += chunk;
    const messages: string[] = [];
    const lines = this.buffer.split(/\r\n|\r|\n/);
    // The last piece may be a line still on its way.
    this.buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (line === '') {
        if (this.data.length > 0 && !this.named) {
          messages.push(this.data.join('\n'));
        }
        this.data = [];
        this.named = false;
        continue;
      }
      if (line.startsWith(':')) continue;

      const colon = line.indexOf(':');
      const field = colon === -1 ? line : line.slice(0, colon);
      let value = colon === -1 ? '' : line.slice(colon + 1);
      if (value.startsWith(' ')) value = value.slice(1);

      if (field === 'data') this.data.push(value);
      else if (field === 'event')
        this.named = value !== '' && value !== 'message';
    }
    return messages;
  }
}
