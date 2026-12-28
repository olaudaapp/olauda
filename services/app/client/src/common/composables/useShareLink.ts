import { useI18n } from 'vue-i18n';
import { isNativeApp } from '@/api/platform';
import { useToast } from './useToast';

export interface ShareLinkOptions {
  /** A message to send along, ahead of the link. */
  text?: string;
  /** What to do with the link where it is only copied. */
  copied?: string;
}

/** Capacitor 8 rejects cancellation with this message and no error code. */
function isCanceled(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'AbortError' ||
      (isNativeApp && error.message === 'Share canceled'))
  );
}

export function useShareLink() {
  const toast = useToast();
  const { t } = useI18n();
  const canShare = isNativeApp || typeof navigator.share === 'function';

  async function openShareSheet(data: { url: string } | { text: string }) {
    if (isNativeApp) {
      const { Share } = await import('@capacitor/share');
      await Share.share(data);
    } else {
      await navigator.share(data);
    }
  }

  /**
   * Opens the share sheet, or copies the link where there is none. Has to be
   * called right in the handler of a tap, or the browser refuses both.
   * Resolves to whether the link went out.
   */
  async function shareLink(
    url: string,
    { text, copied }: ShareLinkOptions = {},
  ): Promise<boolean> {
    if (!url) return false;
    // In one piece: given a text and a link, WhatsApp on iPhone sends only
    // the text.
    const message = text && `${text}\n${url}`;
    const data = message ? { text: message } : { url };
    try {
      if (isNativeApp || (canShare && (navigator.canShare?.(data) ?? true))) {
        await openShareSheet(data);
        return true;
      }
    } catch (error) {
      // Dismissing a share sheet must never put the link on the clipboard.
      if (isCanceled(error)) return false;
    }

    try {
      await navigator.clipboard.writeText(message || url);
      toast(copied ?? t('common.success.copy_link'));
      return true;
    } catch {
      toast.error(t('common.errors.copy_link'));
      return false;
    }
  }

  return { canShare, shareLink };
}
