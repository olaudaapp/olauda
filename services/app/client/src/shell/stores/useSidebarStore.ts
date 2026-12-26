import { defineStore } from 'pinia';
import { useLocalStorage } from '@vueuse/core';

/** Opens the sidebar beside a page that still has its full width then. */
const ROOMY_SCREEN = '(width >= 1280px)';

export const useSidebarStore = defineStore('sidebar', () => {
  // Stored once the user chose, so until then the screen decides.
  const expanded = useLocalStorage(
    'olauda:sidebar-expanded',
    window.matchMedia(ROOMY_SCREEN).matches,
    { writeDefaults: false },
  );

  function toggle() {
    expanded.value = !expanded.value;
  }

  return { expanded, toggle };
});
