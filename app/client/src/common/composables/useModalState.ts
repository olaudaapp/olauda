import { ref, shallowRef, type Ref, type ShallowRef } from 'vue';

export interface ModalState<TPayload> {
  isOpen: Ref<boolean>;
  key: Ref<number>;
  payload: ShallowRef<TPayload | null>;
  open: (next: TPayload) => void;
  close: () => void;
}

/**
 * The state every app-wide modal shares. The payload outlives the close, so a
 * modal can still render it while it animates out. `key` changes on every
 * open, for modals that remount to start from a clean form.
 */
export function useModalState<TPayload = void>(): ModalState<TPayload> {
  const isOpen = ref(false);
  const key = ref(0);
  const payload = shallowRef<TPayload | null>(null);

  function open(next: TPayload) {
    payload.value = next;
    key.value += 1;
    isOpen.value = true;
  }

  function close() {
    isOpen.value = false;
  }

  return { isOpen, key, payload, open, close };
}
