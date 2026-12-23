import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

/**
 * Full pages a page opens over itself, such as the steps of a setup, named by
 * `parameter` of its query. Each is a step in the history, so the back button
 * and the back gestures return to the page as it was instead of leaving it.
 *
 * What a subpage works on lives in the page's memory, so an address that names
 * one, after a reload, opens the page itself.
 */
export function useSubpage<Name extends string>(parameter: string) {
  const route = useRoute();
  const router = useRouter();

  if (parameter in route.query) {
    const { [parameter]: _stale, ...query } = route.query;
    void router.replace({ query });
  }

  const hasOpened = ref(false);
  const subpage = computed(() =>
    hasOpened.value
      ? ((route.query[parameter] as Name | undefined) ?? null)
      : null,
  );

  const position = () => Number(router.options.history.state.position ?? 0);
  const ownPosition = position();

  function open(name: Name) {
    hasOpened.value = true;
    return router.push({ query: { ...route.query, [parameter]: name } });
  }

  const close = () => router.back();

  /** Goes back to the page itself, past every subpage opened from it. */
  function closeAll(): Promise<void> {
    const opened = position() - ownPosition;
    if (opened <= 0) return Promise.resolve();
    return new Promise((resolve) => {
      const stop = router.afterEach(() => {
        stop();
        resolve();
      });
      router.go(-opened);
    });
  }

  return { subpage, open, close, closeAll };
}
