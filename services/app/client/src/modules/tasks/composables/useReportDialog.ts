import { ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ReportCategory } from '@/api/schema';
import { toastError } from '@/api/toastError';
import { useToast } from '@/common/composables/useToast';
import { haptic } from '@/common/utils/haptics';

export interface Report {
  category: ReportCategory | null;
  reason: string;
}

interface ReportDialogOptions<T> {
  send: (reported: T, report: Report) => Promise<unknown>;
  /** Locale keys of what is said afterwards. */
  messages: { success: string; error: string };
}

/**
 * The dialog that reports a task, a note or a single file, both parts of a
 * report optional.
 */
export function useReportDialog<T>({ send, messages }: ReportDialogOptions<T>) {
  const { t } = useI18n();
  const toast = useToast();

  const reported = shallowRef<T | null>(null);
  const isOpen = ref(false);
  const isSending = ref(false);
  const category = ref<ReportCategory | null>(null);
  const reason = ref('');

  function open(target: T) {
    reported.value = target;
    category.value = null;
    reason.value = '';
    isOpen.value = true;
  }

  function cancel() {
    isOpen.value = false;
  }

  /** Stays open until it went through, so nothing has to be written twice. */
  async function submit() {
    const target = reported.value;
    if (target === null || isSending.value) return;

    isSending.value = true;
    try {
      await send(target, { category: category.value, reason: reason.value });
      // Closed while sending, it may be open for something else by now.
      if (reported.value === target) cancel();
      haptic('success');
      toast(t(messages.success));
    } catch (e) {
      toastError(e, t(messages.error));
    } finally {
      isSending.value = false;
    }
  }

  return {
    isOpen,
    isSending,
    category,
    reason,
    open,
    cancel,
    submit,
  };
}
