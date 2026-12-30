import { useI18n } from 'vue-i18n';
import { toastError } from '@/api/toastError';
import { isNativeApp } from '@/api/platform';
import type { ReauthRequest } from '@/api/reauth';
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

  let inFlight: Promise<boolean> | null = null;

  function confirmReauth(request: ReauthRequest): Promise<boolean> {
    if (inFlight) return inFlight;

    inFlight = (async () => {
      const pending = pendingActionFromRequest(request);
      if (!isNativeApp && pending) {
        rememberPendingReauth(pending);
      }

      try {
        const outcome = await openAccountAction('confirm', {
          intent: pending?.kind,
        });
        // Whoever went back must not have the action run by a later one.
        if (!isNativeApp) clearPendingReauth();
        return outcome === 'done';
      } catch (err: unknown) {
        if (!isNativeApp) clearPendingReauth();
        toastError(err, t('auth.errors.reauth'));
        return false;
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  }

  return { confirmReauth };
}
