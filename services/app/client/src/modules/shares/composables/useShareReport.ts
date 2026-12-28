import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useMutation } from '@tanstack/vue-query';
import api, { unwrap } from '@/api/client';
import type { ReportCategory, ReportShareDto } from '@/api/schema';
import { apiErrorMessage } from '@/api/errors';
import { useToast } from '@/common/composables/useToast';
import { haptic } from '@/common/utils/haptics';
import type { ShareTarget } from '@/modules/shares/types';

/** What nobody mistypes; the server has the last word. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Reporting what a share link shows, which takes no account. */
export function useShareReport(token: () => string) {
  const { t } = useI18n();
  const toast = useToast();

  const isReporting = ref(false);
  const category = ref<ReportCategory | null>(null);
  const reason = ref('');
  const email = ref('');
  const emailError = ref('');

  const report = useMutation({
    mutationFn: (body: ReportShareDto) =>
      unwrap(
        api.POST('/shares/{token}/reports', {
          params: { path: { token: token() } },
          body,
        }),
      ),
  });

  function startReport() {
    category.value = null;
    reason.value = '';
    email.value = '';
    emailError.value = '';
    isReporting.value = true;
  }

  function cancelReport() {
    isReporting.value = false;
  }

  /** Stays open until it went through, so nothing has to be written twice. */
  async function sendReport(kind: ShareTarget['kind']): Promise<void> {
    const address = email.value.trim();
    emailError.value =
      !address || EMAIL_PATTERN.test(address)
        ? ''
        : t('tasks.errors.email_invalid');
    if (emailError.value) return;

    const isTask = kind === 'task';
    try {
      await report.mutateAsync({
        category: category.value,
        reason: reason.value,
        email: address || null,
      });
      isReporting.value = false;
      haptic('success');
      toast(t(isTask ? 'tasks.success.report' : 'notes.success.report'));
    } catch (error) {
      const fallback = isTask ? 'tasks.errors.report' : 'notes.errors.report';
      toast.error(apiErrorMessage(error, t(fallback)));
    }
  }

  return {
    isReporting,
    isSending: report.isPending,
    category,
    reason,
    email,
    emailError,
    startReport,
    cancelReport,
    sendReport,
  };
}
