import { defineStore } from 'pinia';
import { ref } from 'vue';
import i18n from '@/i18n';
import {
  canShowNativeSheets,
  showNativeAlert,
} from '@/common/utils/nativeSheet';

export interface ConfirmOptions {
  title: string;
  content: string;
  submitText?: string;
  danger?: boolean;
}

export const useConfirmModal = defineStore('confirm-modal', () => {
  const isOpen = ref(false);
  const options = ref<Required<ConfirmOptions>>({
    title: '',
    content: '',
    submitText: i18n.global.t('common.actions.confirm'),
    danger: false,
  });

  let resolvePending: ((confirmed: boolean) => void) | null = null;

  function ask(next: ConfirmOptions): Promise<boolean> {
    // A dialog replaced by a newer one counts as dismissed.
    resolvePending?.(false);
    options.value = {
      title: next.title,
      content: next.content,
      submitText: next.submitText ?? i18n.global.t('common.actions.confirm'),
      danger: next.danger ?? false,
    };

    const answered = new Promise<boolean>((resolve) => {
      resolvePending = resolve;
    });
    if (canShowNativeSheets()) {
      askNatively(options.value);
    } else {
      isOpen.value = true;
    }
    return answered;
  }

  /** The iOS app asks with the system's alert, falling back to the web's. */
  function askNatively(asked: Required<ConfirmOptions>) {
    const pending = resolvePending;
    showNativeAlert({
      title: asked.title,
      message: asked.content,
      actions: [
        {
          id: 'cancel',
          title: i18n.global.t('common.actions.cancel'),
          style: 'cancel',
        },
        {
          id: 'confirm',
          title: asked.submitText,
          style: asked.danger ? 'destructive' : 'default',
          preferred: !asked.danger,
        },
      ],
    }).then(
      (action) => {
        // A newer question has taken this one's place.
        if (resolvePending !== pending) return;
        answer(action === 'confirm');
      },
      () => {
        if (resolvePending === pending) isOpen.value = true;
      },
    );
  }

  function answer(confirmed: boolean) {
    isOpen.value = false;
    resolvePending?.(confirmed);
    resolvePending = null;
  }

  return { isOpen, options, ask, answer };
});
