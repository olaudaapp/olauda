import { useI18n } from 'vue-i18n';
import { isNativeApp } from '@/api/platform';
import { useToast } from './useToast';

export function useShareLink() {
  const toast = useToast();
  const { t } = useI18n();
  const canShare = isNativeApp || typeof navigator.share === 'function';

  async function openShareSheet(url: string) {
    if (isNativeApp) {
      const { Share } = await import('@capacitor/share');
      await Share.share({ url });
    } else {
      await navigator.share({ url });
    }
  }

  async function shareLink(url: string) {
    if (!url) return;
    try {
      if (
        isNativeApp ||
        (canShare && (navigator.canShare?.({ url }) ?? true))
      ) {
        await openShareSheet(url);
        return;
      }
    } catch (error) {
      // Capacitor 8 rejects cancellation with this message and no error code.
      // Dismissing a share sheet must never put the link on the clipboard.
      if (
        error instanceof Error &&
        (error.name === 'AbortError' ||
          (isNativeApp && error.message === 'Share canceled'))
      )
        return;
    }

    try {
      await navigator.clipboard.writeText(url);
      toast(t('common.success.copy_link'));
    } catch {
      toast.error(t('common.errors.copy_link'));
    }
  }

  return { canShare, shareLink };
}
