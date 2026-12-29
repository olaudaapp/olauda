import { ref, watch } from 'vue';

/**
 * Turns true the first time a dialog opens, which keeps its chunk off the
 * initial load, and stays so, which lets the dialog's close animation play.
 */
export function useMountedOnceOpened(isOpen: () => boolean) {
  const mounted = ref(isOpen());
  if (!mounted.value) {
    watch(
      isOpen,
      () => {
        mounted.value = true;
      },
      { once: true },
    );
  }
  return mounted;
}
