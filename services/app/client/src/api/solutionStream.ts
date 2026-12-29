import api, { unwrap } from './client';
import { ApiError } from './errors';
import { LineSplitter } from './eventStream';
import type { SolutionStreamEvent } from './schema';

export interface SolutionStreamCallbacks {
  onDelta: (text: string) => void;
  onDone: (solution: string) => void;
}

/**
 * Streams an assignment's solution as NDJSON (`application/x-ndjson`), one
 * event per line.
 */
export async function streamTaskSolution(
  groupId: string,
  taskId: string,
  callbacks: SolutionStreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const body = await unwrap(
    api.POST('/groups/{group_id}/items/{id}/solution', {
      params: { path: { group_id: groupId, id: taskId } },
      headers: { accept: 'application/x-ndjson' },
      parseAs: 'stream',
      signal,
    }),
  );
  if (!body) {
    throw new Error('Missing stream body');
  }

  const lines = new LineSplitter();
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  // The request is sent as a clone, for a possible retry, and a clone can lose
  // track of the caller's signal once the original is collected.
  const cancel = () => void reader.cancel().catch(() => {});
  signal?.addEventListener('abort', cancel, { once: true });
  if (signal?.aborted) cancel();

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
      // A cancelled read ends like the stream does.
      signal?.throwIfAborted();
      if (done) break;
      for (const line of lines.push(value)) handleLine(line);
    }
    for (const line of lines.flush()) handleLine(line);
  } finally {
    signal?.removeEventListener('abort', cancel);
    reader.releaseLock();
  }

  if (!completed) {
    throw new Error('Solution stream ended before completion');
  }
}
