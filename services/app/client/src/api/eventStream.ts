import { API_BASE_URL } from './client';
import { isNativeApp } from './platform';
import type { paths } from './schema';

/** The API paths that answer with a live update stream. */
export type EventStreamPath = {
  [P in keyof paths]: paths[P] extends {
    get: {
      responses: { 200: { content: { 'application/x-ndjson': unknown } } };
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
 * The server sends at least an empty line every 15 seconds. With two of them
 * missing, the connection is taken for dead.
 */
const MAX_SILENCE_MS = 40_000;

/**
 * Opens the stream at `url` and reads its events, one JSON object per line
 * (NDJSON), with `fetch`, the same way on every platform: the web app sends
 * its session cookie, the native apps their access token.
 *
 * A connection can also die without closing, such as when a phone changes
 * networks. Reading from it then waits forever, so silence ends the stream too.
 */
export function openEventStream(
  url: string,
  callbacks: EventStreamCallbacks,
): EventStreamConnection {
  const abort = new AbortController();
  let isClosed = false;
  let silence: ReturnType<typeof setTimeout> | undefined;
  const listen = () => {
    clearTimeout(silence);
    silence = setTimeout(() => abort.abort(), MAX_SILENCE_MS);
  };

  void (async () => {
    try {
      const headers = await streamHeaders();
      listen();
      const response = await fetch(url, {
        headers,
        credentials: isNativeApp ? 'omit' : 'include',
        signal: abort.signal,
      });
      if (!response.ok || !response.body) {
        callbacks.onEnd(true);
        return;
      }
      callbacks.onOpen();

      const lines = new LineSplitter();
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          listen();
          for (const line of lines.push(value)) callbacks.onMessage(line);
        }
        // A last event the server ended without its line break.
        for (const line of lines.flush()) callbacks.onMessage(line);
      } finally {
        reader.releaseLock();
      }
      callbacks.onEnd(false);
    } catch {
      if (!isClosed) callbacks.onEnd(false);
    } finally {
      clearTimeout(silence);
    }
  })();

  return {
    close() {
      isClosed = true;
      abort.abort();
    },
  };
}

async function streamHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { accept: 'application/x-ndjson' };
  if (!isNativeApp) return headers;
  const { nativeAccessToken } = await import('./nativeSession');
  const token = await nativeAccessToken();
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

/**
 * Splits text that arrives in arbitrary pieces into its complete lines.
 * Empty lines only keep the connection alive and are skipped.
 */
export class LineSplitter {
  private pending = '';

  push(chunk: string): string[] {
    const lines = (this.pending + chunk).split('\n');
    // The last piece may be a line still on its way.
    this.pending = lines.pop() ?? '';
    return lines.filter((line) => line.trim() !== '');
  }

  /** What is left once the stream ended. */
  flush(): string[] {
    const rest = this.pending;
    this.pending = '';
    return rest.trim() === '' ? [] : [rest];
  }
}
