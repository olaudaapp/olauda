import { computed, proxyRefs, watch, type MaybeRef, type Ref } from 'vue';
import { useToast } from '@/common/composables/useToast';

interface LoadState {
  error: Ref<unknown>;
  /** The load failed with nothing to show for it. */
  isLoadingError: Ref<boolean>;
  isSuccess: Ref<boolean>;
}

/**
 * Several loads as one, for those that usually fail together: it has failed
 * once any of them has, and has succeeded once all of them have.
 */
export function combineLoads(
  loads: () => readonly {
    [K in keyof LoadState]: MaybeRef<LoadState[K]['value']>;
  }[],
): LoadState {
  const states = computed(() => loads().map((load) => proxyRefs(load)));
  return {
    error: computed(() => states.value.find(({ error }) => error)?.error),
    isLoadingError: computed(() =>
      states.value.some(({ isLoadingError }) => isLoadingError),
    ),
    isSuccess: computed(() => states.value.every(({ isSuccess }) => isSuccess)),
  };
}

/**
 * Tells the user once that a view stayed empty because its data failed to
 * load. Background refetches of data still on screen stay silent, and a
 * failure that persists is not repeated on every refetch, only after the
 * data loaded again in between, which also takes the message away.
 */
export function useLoadErrorToast(
  load: LoadState,
  message: (error: unknown) => string,
): void {
  const toast = useToast();
  let reportedId: number | undefined;

  watch(load.isSuccess, (loaded) => {
    if (!loaded || reportedId === undefined) return;
    toast.dismiss(reportedId);
    reportedId = undefined;
  });
  watch(
    load.isLoadingError,
    (failed) => {
      if (!failed || reportedId !== undefined) return;
      reportedId = toast.error(message(load.error.value), { silent: true });
    },
    { immediate: true },
  );
}
