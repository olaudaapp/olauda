import { useI18n } from 'vue-i18n';
import { useToast } from '@/common/composables/useToast';

/** Copies a link and tells the user; resolves to whether it worked. */
export function useCopyLink(): (url: string) => Promise<boolean> {
  const { t } = useI18n();
  const toast = useToast();

  return async (url) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      toast.error(t('common.errors.copy_link'));
      return false;
    }
    toast(t('common.success.copy_link'));
    return true;
  };
}
