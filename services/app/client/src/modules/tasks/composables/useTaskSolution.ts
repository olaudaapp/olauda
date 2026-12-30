import {
  onScopeDispose,
  ref,
  watch,
  type MaybeRefOrGetter,
  toValue,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { useQueryClient } from '@tanstack/vue-query';
import { toastError } from '@/api/toastError';
import { streamTaskSolution } from '@/api/solutionStream';
import { taskKeys, updateCachedTask } from '@/modules/tasks/utils/taskQueries';

export type SolutionPhase = 'idle' | 'loading' | 'streaming' | 'revealed';

const WORD_TICK_NORMAL_MS = 24;
const WORD_TICK_FAST_MS = 10;
const FAST_QUEUE_THRESHOLD = 18;

/** Splits an incoming delta into word-sized chunks while keeping whitespace. */
function tokenizeWords(chunk: string): string[] {
  return chunk.match(/\S+\s*|\s+/g) ?? [chunk];
}

/**
 * Drives the assignment solution lifecycle:
 * - starts behind a button even when a solution is already saved;
 * - reveals an existing solution immediately with a staggered animation;
 * - for the first user, transitions smoothly from button -> loading bar ->
 *   word-by-word streaming text -> saved solution.
 */
export function useTaskSolution(options: {
  groupId: MaybeRefOrGetter<string>;
  taskId: MaybeRefOrGetter<string>;
  solution: MaybeRefOrGetter<string | null | undefined>;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();

  const phase = ref<SolutionPhase>('idle');
  const displayedText = ref('');
  const staggerReveal = ref(false);

  let abortController: AbortController | null = null;
  let drainTimer: ReturnType<typeof setTimeout> | null = null;
  let wordQueue: string[] = [];
  let pendingFinalSolution: string | null = null;
  let streamFinished = false;

  function stopDrain() {
    if (drainTimer !== null) {
      clearTimeout(drainTimer);
      drainTimer = null;
    }
  }

  function reset() {
    abortController?.abort();
    abortController = null;
    stopDrain();
    wordQueue = [];
    pendingFinalSolution = null;
    streamFinished = false;
    phase.value = 'idle';
    displayedText.value = '';
    staggerReveal.value = false;
  }

  function finishReveal(
    groupId: string,
    taskId: string,
    finalSolution: string,
  ) {
    stopDrain();
    displayedText.value = finalSolution;
    phase.value = 'revealed';
    updateCachedTask(queryClient, groupId, taskId, {
      solution: finalSolution,
      canGenerateSolution: false,
    });
    void queryClient.invalidateQueries({ queryKey: taskKeys.all(groupId) });
  }

  function scheduleDrain(groupId: string, taskId: string) {
    if (drainTimer !== null) return;

    const step = () => {
      drainTimer = null;
      const next = wordQueue.shift();
      if (next !== undefined) {
        if (phase.value === 'loading') {
          phase.value = 'streaming';
        }
        displayedText.value += next;
      }

      if (wordQueue.length > 0) {
        const delay =
          streamFinished || wordQueue.length > FAST_QUEUE_THRESHOLD
            ? WORD_TICK_FAST_MS
            : WORD_TICK_NORMAL_MS;
        drainTimer = setTimeout(step, delay);
      } else if (streamFinished && pendingFinalSolution !== null) {
        finishReveal(groupId, taskId, pendingFinalSolution);
      }
    };

    step();
  }

  async function open() {
    if (phase.value !== 'idle') return;

    const existing = toValue(options.solution);
    if (existing) {
      staggerReveal.value = true;
      displayedText.value = existing;
      phase.value = 'revealed';
      return;
    }

    const groupId = toValue(options.groupId);
    const taskId = toValue(options.taskId);

    staggerReveal.value = false;
    displayedText.value = '';
    wordQueue = [];
    pendingFinalSolution = null;
    streamFinished = false;
    phase.value = 'loading';

    abortController = new AbortController();
    const { signal } = abortController;

    try {
      await streamTaskSolution(
        groupId,
        taskId,
        {
          onDelta(text) {
            if (signal.aborted) return;
            wordQueue.push(...tokenizeWords(text));
            scheduleDrain(groupId, taskId);
          },
          onDone(solution) {
            if (signal.aborted) return;
            streamFinished = true;
            pendingFinalSolution = solution;
            // If the server already had a cached solution (no deltas arrived),
            // reveal it immediately with the smooth staggered animation.
            if (displayedText.value === '' && wordQueue.length === 0) {
              staggerReveal.value = true;
              finishReveal(groupId, taskId, solution);
            } else {
              scheduleDrain(groupId, taskId);
            }
          },
        },
        signal,
      );
    } catch (e: unknown) {
      if (signal.aborted) return;
      reset();
      toastError(e, t('tasks.errors.generate_solution'));
    } finally {
      if (abortController?.signal === signal) {
        abortController = null;
      }
    }
  }

  watch(() => toValue(options.taskId), reset);

  // A change to the task drops what was written for it, so what is on screen
  // no longer answers the task.
  watch(
    () => toValue(options.solution),
    (saved) => {
      if (phase.value === 'revealed' && saved !== displayedText.value) reset();
    },
  );

  onScopeDispose(reset);

  return {
    phase,
    displayedText,
    staggerReveal,
    open,
  };
}
