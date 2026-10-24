import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  browserSupportsWebAuthn,
  startRegistration,
} from '@simplewebauthn/browser';
import api, { unwrap } from '@/api/client';
import { parseUserAgent } from '@/common/utils/userAgent';
import {
  isPasskeyDismissed,
  passkeyErrorMessage,
} from '@/modules/auth/utils/passkeyErrors';
import { creationOptions } from '@/modules/auth/utils/passkeyOptions';

/** Adds a passkey on this device, named after it. */
export function usePasskeyRegistration(
  onAdded: () => void,
  onFailure: (err: unknown) => Promise<boolean>,
) {
  const { t } = useI18n();

  const supported = browserSupportsWebAuthn();
  const adding = ref(false);
  const error = ref('');

  function deviceName(): string {
    const { browser, os } = parseUserAgent(navigator.userAgent);
    if (browser && os) return t('account.passkeys.device', { browser, os });
    return os ?? browser ?? t('account.passkeys.default_name');
  }

  async function add(): Promise<void> {
    if (adding.value) return;
    adding.value = true;
    error.value = '';
    try {
      const registration = await unwrap(
        api.POST('/auth/account-action/passkey/start'),
      );
      const credential = await startRegistration({
        optionsJSON: creationOptions(registration),
      });
      await unwrap(
        api.POST('/auth/account-action/passkey/finish', {
          body: { name: deviceName(), credential },
        }),
      );
      onAdded();
    } catch (err: unknown) {
      if (await onFailure(err)) return;
      if (!isPasskeyDismissed(err)) {
        error.value = passkeyErrorMessage(err, 'account.errors.add_passkey');
      }
    } finally {
      adding.value = false;
    }
  }

  return { supported, adding, error, add };
}
