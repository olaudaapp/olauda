import { useI18n } from 'vue-i18n';
import { useDismissibleNotice } from '@/modules/account/composables/useDismissibleNotice';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

/**
 * The member's permission for Google Gemini to process what they add to a
 * group, asked once before the first request that sends it there
 * (`@/api/aiConsent`). Allowing it is kept with the account's dismissed
 * notices, so it is asked once per account, not per device.
 */
export function useAiConsent() {
  const { t } = useI18n();
  const confirmModal = useConfirmModal();
  const notice = useDismissibleNotice('aiProcessing');

  // Several files uploaded at once share one question.
  let asking: Promise<boolean> | null = null;

  async function ask(): Promise<boolean> {
    const allowed = await confirmModal.ask({
      title: t('account.confirm_allow_ai_processing.title'),
      content: t('account.confirm_allow_ai_processing.description'),
      submitText: t('common.actions.allow'),
    });
    if (allowed) notice.dismiss();
    return allowed;
  }

  function confirmAiConsent(): Promise<boolean> {
    if (notice.isDismissed.value) return Promise.resolve(true);
    asking ??= ask().finally(() => {
      asking = null;
    });
    return asking;
  }

  return { confirmAiConsent };
}
