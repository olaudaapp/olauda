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
 * Where to open an event stream. A stream cannot go through the typed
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
   * The stream ended. `refused` when the server answered with an error, such
   * as for an expired access token, which the caller may fix before opening
   * it again; otherwise the connection dropped or the server ended it.
   */
  onEnd: (refused: boolean) => void;
}

export interface EventStreamConnection {
  close: () => void;
}

/**
 * Opens the stream at `url` and reads its events with `fetch`, the same way
 * on every platform: the web app sends its session cookie, the native apps
 * their access token, which `EventSource` could not send.
 */
export function openEventStream(
  url: string,
  callbacks: EventStreamCallbacks,
): EventStreamConnection {
  const abort = new AbortController();

  void (async () => {
    try {
      const response = await fetch(url, {
        headers: await streamHeaders(),
        credentials: isNativeApp ? 'omit' : 'include',
        signal: abort.signal,
      });
      if (!response.ok || !response.body) {
        callbacks.onEnd(true);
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
      callbacks.onEnd(false);
    } catch {
      if (!abort.signal.aborted) callbacks.onEnd(false);
    }
  })();

  return { close: () => abort.abort() };
}

async function streamHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { accept: 'text/event-stream' };
  if (!isNativeApp) return headers;
  const { nativeAccessToken } = await import('./nativeSession');
  const token = await nativeAccessToken();
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

/**
 * Splits server-sent events (WHATWG HTML, "Server-sent events") into the data
 * of each message, from text that arrives in arbitrary pieces. Only unnamed
 * messages count; the server sends no other, and comments, which keep the
 * connection alive, are skipped.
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
