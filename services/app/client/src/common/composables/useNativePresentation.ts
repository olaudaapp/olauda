import { computed, ref, watch, type ComputedRef } from 'vue';
import {
  canShowNativeSheets,
  dismissNativeSheet,
} from '@/common/utils/nativeSheet';

/**
 * Shows a dialog as the system's own whenever `open` turns true and the app
 * can (nativeSheet.ts), through `present`, which resolves once it has closed
 * and reports the outcome itself. Returns whether the web dialog is open,
 * which it is only when the native one is not shown or failed to show.
 * Closing `open` while the native dialog shows closes that too.
 */
export function useNativePresentation(
  open: () => boolean,
  present: () => Promise<void>,
  canPresent: () => boolean = () => true,
): { webOpen: ComputedRef<boolean> } {
  // Decided when the dialog opens, so the plugin answering while a web
  // dialog shows does not close it.
  const presentedNatively = ref(false);

  watch(
    open,
    (isOpen) => {
      if (!isOpen) {
        if (presentedNatively.value) dismissNativeSheet();
        presentedNatively.value = false;
        return;
      }
      if (!canShowNativeSheets() || !canPresent()) return;
      presentedNatively.value = true;
      // Should the system refuse, the web dialog shows instead.
      present().catch(() => {
        presentedNatively.value = false;
      });
    },
    { immediate: true },
  );

  return { webOpen: computed(() => open() && !presentedNatively.value) };
}
