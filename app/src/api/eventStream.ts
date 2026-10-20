import { API_BASE_URL } from './client';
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
