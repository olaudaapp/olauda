import { useI18n } from 'vue-i18n';
import { apiErrorMessage } from '@/api/errors';
import { isNativeApp } from '@/api/platform';
import type { ReauthRequest } from '@/api/reauth';
import { useToast } from '@/common/composables/useToast';
import { openAccountAction } from '@/modules/auth/utils/accountActions';
import {
  clearPendingReauth,
  pendingActionFromRequest,
  rememberPendingReauth,
} from '@/modules/auth/utils/pendingReauth';

/**
 * Hands identity confirmation directly to the authorization server without an
 * extra interstitial dialog. On the web, remembers the interrupted action so
 * it finishes automatically once the browser returns; on native apps, opens
 * the system browser and lets the API client retry in place.
 */
export function useReauth() {
  const { t } = useI18n();
  const toast = useToast();

  let inFlight: Promise<boolean> | null = null;

  function confirmReauth(request: ReauthRequest): Promise<boolean> {
    if (inFlight) return inFlight;

    inFlight = (async () => {
      const pending = pendingActionFromRequest(request);
      if (!isNativeApp && pending) {
        rememberPendingReauth(pending);
      }

      try {
        return (
          (await openAccountAction('confirm', { intent: pending?.kind })) ===
          'done'
        );
      } catch (err: unknown) {
        if (!isNativeApp) clearPendingReauth();
        toast.error(apiErrorMessage(err, t('auth.errors.reauth')));
        return false;
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  }

  return { confirmReauth };
}
