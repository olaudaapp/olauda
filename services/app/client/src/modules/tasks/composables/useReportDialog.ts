import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ReportCategory } from '@/api/schema';
import { toastError } from '@/api/toastError';
import { useToast } from '@/common/composables/useToast';
import { haptic } from '@/common/utils/haptics';

interface Report {
  category: ReportCategory | null;
  reason: string;
}

interface ReportDialogOptions {
  send: (id: string, report: Report) => Promise<unknown>;
  /** Locale keys of what is said afterwards. */
  messages: { success: string; error: string };
}

/** The dialog that reports a task or note, both parts of a report optional. */
export function useReportDialog({ send, messages }: ReportDialogOptions) {
  const { t } = useI18n();
  const toast = useToast();

  const reportedId = ref<string | null>(null);
  const category = ref<ReportCategory | null>(null);
  const reason = ref('');

  function reset(id: string | null) {
    reportedId.value = id;
    category.value = null;
    reason.value = '';
  }

  const open = (id: string) => reset(id);
  const cancel = () => reset(null);

  async function submit() {
    const id = reportedId.value;
    if (!id) return;
    const report = { category: category.value, reason: reason.value };
    cancel();

    try {
      await send(id, report);
      haptic('success');
      toast(t(messages.success));
    } catch (e) {
      toastError(e, t(messages.error));
    }
  }

  return {
    isOpen: computed(() => reportedId.value !== null),
    category,
    reason,
    open,
    cancel,
    submit,
  };
}
