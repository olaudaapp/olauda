import { computed } from 'vue';
import { createSharedComposable } from '@vueuse/core';
import { isNativeApp } from '@/api/platform';
import { useInputMode } from '@/common/composables/useInputMode';
import { useIsMobileViewport } from '@/common/composables/useViewport';

/** A tablet can have a sidebar and still need room for an on-screen keyboard. */
export const useTouchSearch = createSharedComposable(() => {
  const narrow = useIsMobileViewport();
  const { inputMode } = useInputMode();
  return computed(
    () => isNativeApp || narrow.value || inputMode.value === 'touch',
  );
});
