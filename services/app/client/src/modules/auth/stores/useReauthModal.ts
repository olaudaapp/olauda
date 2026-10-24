import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useReauthModal = defineStore('reauth-modal', () => {
  const isOpen = ref(false);

  let pending: Promise<boolean> | null = null;
  let resolvePending: ((confirmed: boolean) => void) | null = null;

  /**
   * Resolves `true` once the user confirmed and `false` if they cancelled.
   * Requests made while the dialog is up share it, so several protected
   * calls at once ask only once.
   */
  function request(): Promise<boolean> {
    if (pending) return pending;
    isOpen.value = true;
    pending = new Promise((resolve) => {
      resolvePending = resolve;
    });
    return pending;
  }

  function settle(confirmed: boolean) {
    isOpen.value = false;
    resolvePending?.(confirmed);
    pending = null;
    resolvePending = null;
  }

  return { isOpen, request, settle };
});
