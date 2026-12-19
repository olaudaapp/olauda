import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { SearchMode } from '@/modules/search/types';

export const useSearchModal = defineStore('search-modal', () => {
  const isOpen = ref(false);
  const mode = ref<SearchMode>('default');
  /** Unlike isOpen, stays set while the search animates closed. */
  const isVisible = ref(false);
  /** While the finger controls the reveal, the palette is inert even at 100%. */
  const pullProgress = ref<number | null>(null);
  const isPulling = computed(() => pullProgress.value !== null);
  const revealClasses = computed(() => ({
    'search-reveal': true,
    'search-open': isOpen.value,
    'search-pull': isPulling.value,
  }));
  const pullStyle = computed(() =>
    pullProgress.value === null ? undefined : { '--pull': pullProgress.value },
  );

  function open(nextMode: SearchMode = 'default') {
    pullProgress.value = null;
    mode.value = nextMode;
    isOpen.value = true;
    isVisible.value = true;
  }

  function close() {
    isOpen.value = false;
  }

  /** A search reopened mid-animation is still visible when the old one finishes. */
  function onHidden() {
    isVisible.value = isOpen.value;
  }

  return {
    isOpen,
    mode,
    isVisible,
    pullProgress,
    isPulling,
    revealClasses,
    pullStyle,
    open,
    close,
    onHidden,
  };
});
