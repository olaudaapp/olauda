import { useI18n } from 'vue-i18n';
import { useConfirmModal } from '@/shell/stores/useConfirmModal';

/** Asks whether what was entered or changed may be lost. */
export function useConfirmDiscard() {
  const { t } = useI18n();
  const confirmModal = useConfirmModal();

  return (): Promise<boolean> =>
    confirmModal.ask({
      title: t('common.confirm_discard.title'),
      content: t('common.confirm_discard.description'),
      submitText: t('common.actions.discard'),
      danger: true,
    });
}
