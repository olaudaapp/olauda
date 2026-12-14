import { ref } from 'vue';
import { createGlobalState } from '@vueuse/core';

/**
 * Whether the detail pane of the split view on screen is scrolled. The pane
 * scrolls on its own rather than with the window, so the fades that blur
 * content scrolled under the header read this beside the window's scroll.
 */
export const useSplitDetailScroll = createGlobalState(() => {
  const isDetailScrolled = ref(false);
  return { isDetailScrolled };
});
