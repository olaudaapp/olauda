import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import type * as SolutionStreamModule from './solutionStream';

const BASE_URL = 'http://api.test';
const SOLUTION_PATH = '/groups/group-1/items/task-1/solution';
const ACCESS_TOKEN_EXPIRED = {
  error: 'Access token is invalid or has expired.',
  code: 'AUTH_REQUIRED',
};

let stream: typeof SolutionStreamModule;

const events = (...sent: object[]) =>
  new Response(sent.map((event) => `${JSON.stringify(event)}\n`).join(''));

function generate(signal?: AbortSignal) {
  const deltas: string[] = [];
  const onDone = vi.fn();
  const finished = stream.streamTaskSolution(
    'group-1',
    'task-1',
    { onDelta: (text) => deltas.push(text), onDone },
    signal,
  );
  return { finished, deltas, onDone };
}

beforeAll(async () => {
  vi.stubEnv('VITE_API_URL', BASE_URL);
  stream = await import('./solutionStream');
});

beforeEach(() => {
  const window = Object.assign(new EventTarget(), {
    location: { origin: 'http://app.test' },
  });
  vi.stubGlobal('window', window);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('streamTaskSolution', () => {
  it('refreshes an expired access token and then streams the solution', async () => {
    const paths: string[] = [];
    vi.stubGlobal('fetch', (request: Request) => {
      const path = new URL(request.url).pathname;
      paths.push(path);
      if (path === '/auth/refresh') {
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (paths.filter((called) => called === path).length === 1) {
        return Promise.resolve(
          Response.json(ACCESS_TOKEN_EXPIRED, { status: 401 }),
        );
      }
      return Promise.resolve(
        events(
          { type: 'delta', text: 'x = ' },
          { type: 'delta', text: '4' },
          { type: 'done', solution: 'x = 4' },
        ),
      );
    });

    const { finished, deltas, onDone } = generate();
    await finished;

    expect(paths).toEqual([SOLUTION_PATH, '/auth/refresh', SOLUTION_PATH]);
    expect(deltas).toEqual(['x = ', '4']);
    expect(onDone).toHaveBeenCalledWith('x = 4');
  });

  it('ends the request when the caller gives up while it streams', async () => {
    const cancel = vi.fn();
    const sent = vi.fn(() =>
      Promise.resolve(new Response(new ReadableStream({ cancel }))),
    );
    vi.stubGlobal('fetch', sent);
    const leave = new AbortController();
    const { finished } = generate(leave.signal);
    await vi.waitFor(() => expect(sent).toHaveBeenCalled());

    leave.abort();

    await expect(finished).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(cancel).toHaveBeenCalled());
  });

  it('fails with the error the stream reports', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        events({ type: 'error', code: 'AI_UNAVAILABLE', message: 'Busy.' }),
      ),
    );

    await expect(generate().finished).rejects.toMatchObject({
      code: 'AI_UNAVAILABLE',
    });
  });

  it('fails when the stream ends before the solution is done', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(events({ type: 'delta', text: 'x = ' })),
    );

    const { finished, onDone } = generate();

    await expect(finished).rejects.toThrow('ended before completion');
    expect(onDone).not.toHaveBeenCalled();
  });
});
