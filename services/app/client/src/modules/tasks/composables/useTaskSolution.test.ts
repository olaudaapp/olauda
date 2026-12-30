import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, type EffectScope, type Ref } from 'vue';
import type { SolutionStreamCallbacks } from '@/api/solutionStream';
import { updateCachedTask } from '@/modules/tasks/utils/taskQueries';
import { useTaskSolution } from './useTaskSolution';

const streamTaskSolution = vi.hoisted(() => vi.fn());
vi.mock('@/api/solutionStream', () => ({ streamTaskSolution }));
vi.mock('@/api/toastError', () => ({ toastError: vi.fn() }));
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock('@tanstack/vue-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('@/modules/tasks/utils/taskQueries', () => ({
  taskKeys: { all: () => [] },
  updateCachedTask: vi.fn(),
}));

let scope: EffectScope;
/** What the server has saved for the task. */
let saved: Ref<string | null>;

beforeEach(() => {
  vi.useFakeTimers();
  scope = effectScope();
  saved = ref(null);
  vi.mocked(updateCachedTask).mockImplementation((_, __, ___, change) => {
    saved.value = change.solution ?? null;
  });
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});

const start = () =>
  scope.run(() =>
    useTaskSolution({ groupId: 'group', taskId: 'task', solution: saved }),
  )!;

describe('useTaskSolution', () => {
  it('shows a saved solution at once', async () => {
    saved.value = 'x = 2';
    const { phase, displayedText, open } = start();

    await open();

    expect(phase.value).toBe('revealed');
    expect(displayedText.value).toBe('x = 2');
    expect(streamTaskSolution).not.toHaveBeenCalled();
  });

  it('takes a solution away that a change to the task has outdated', async () => {
    saved.value = 'x = 2';
    const { phase, displayedText, open } = start();
    await open();

    saved.value = null;
    await nextTick();

    expect(phase.value).toBe('idle');
    expect(displayedText.value).toBe('');
  });

  it('keeps a solution that was just written once it is saved', async () => {
    streamTaskSolution.mockImplementation(
      (_: string, __: string, { onDelta, onDone }: SolutionStreamCallbacks) => {
        onDelta('x = ');
        onDelta('2');
        onDone('x = 2');
        return Promise.resolve();
      },
    );
    const { phase, displayedText, open } = start();

    await open();
    await vi.runAllTimersAsync();

    expect(saved.value).toBe('x = 2');
    expect(phase.value).toBe('revealed');
    expect(displayedText.value).toBe('x = 2');
  });
});
