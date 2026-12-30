import { useEventListener } from '@vueuse/core';

/**
 * Runs `onRestore` when the browser brings this page back as it was left,
 * such as with its Back button at Google. Nothing loads again then, so a page
 * that stayed busy until it was gone would stay busy for good.
 */
export function usePageRestore(onRestore: () => void | Promise<void>): void {
  useEventListener(window, 'pageshow', (event) => {
    if (event.persisted) void onRestore();
  });
}
