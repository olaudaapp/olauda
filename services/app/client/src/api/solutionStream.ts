import { requestAiConsent } from './aiConsent';
import { API_BASE_URL } from './client';
import { ApiError, isAiProcessingNotAllowed } from './errors';
import { LineSplitter } from './eventStream';
import { appVersion, clientPlatform, isNativeApp } from './platform';
import type { paths, SolutionStreamEvent } from './schema';

type SolutionStreamPath = '/groups/{group_id}/items/{id}/solution';
type SolutionStreamParams =
  paths[SolutionStreamPath]['post']['parameters']['path'];

function solutionStreamUrl(params: SolutionStreamParams): string {
  const path =
    '/groups/{group_id}/items/{id}/solution' satisfies SolutionStreamPath;
  const filled = path
    .replace('{group_id}', encodeURIComponent(params.group_id))
    .replace('{id}', encodeURIComponent(params.id));
  return `${API_BASE_URL}${filled}`;
}

export interface SolutionStreamCallbacks {
  onDelta: (text: string) => void;
  onDone: (solution: string) => void;
}

/**
 * Streams an assignment's solution as NDJSON (`application/x-ndjson`), the same
 * way `openEventStream` reads live updates across web and native platforms.
 */
export async function streamTaskSolution(
  groupId: string,
  taskId: string,
  callbacks: SolutionStreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const send = async () =>
    fetch(solutionStreamUrl({ group_id: groupId, id: taskId }), {
      method: 'POST',
      headers: await streamHeaders(),
      credentials: isNativeApp ? 'omit' : 'include',
      signal,
    });

  let response = await send();
  // Google Gemini writes the solution, which the member has to allow first.
  if (!response.ok) {
    const error = await refusal(response);
    if (!isAiProcessingNotAllowed(error) || !(await requestAiConsent())) {
      throw error;
    }
    response = await send();
    if (!response.ok) throw await refusal(response);
  }

  if (!response.body) {
    throw new Error('Missing stream body');
  }

  const lines = new LineSplitter();
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();

  let completed = false;
  const handleLine = (line: string) => {
    const event = JSON.parse(line) as SolutionStreamEvent;
    if (event.type === 'delta') {
      callbacks.onDelta(event.text);
    } else if (event.type === 'done') {
      completed = true;
      callbacks.onDone(event.solution);
    } else if (event.type === 'error') {
      throw new ApiError(502, {
        code: event.code ?? undefined,
        error: event.message,
      });
    }
  };

  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      for (const line of lines.push(value)) handleLine(line);
    }
    for (const line of lines.flush()) handleLine(line);
  } finally {
    reader.releaseLock();
  }

  if (!completed) {
    throw new Error('Solution stream ended before completion');
  }
}

async function streamHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { accept: 'application/x-ndjson' };
  if (!isNativeApp) return headers;
  headers['x-client-platform'] = clientPlatform;
  headers['x-client-version'] = appVersion;
  const { nativeAccessToken } = await import('./nativeSession');
  const token = await nativeAccessToken();
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

async function refusal(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => undefined);
  return new ApiError(response.status, body);
}
