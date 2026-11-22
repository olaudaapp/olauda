import i18n from '@/i18n';
import { apiErrorCode, apiErrorMessage, isReauthDeclined } from '@/api/errors';
import type { ErrorCode } from '@/api/schema';

/**
 * Why renaming or removing a passkey was refused, where the user can act on
 * it. Adding one, and every passkey ceremony, happens at the auth client.
 */
const MESSAGE_KEYS: Partial<Record<ErrorCode, string>> = {
  LAST_SIGN_IN_METHOD: 'auth.errors.last_sign_in_method',
  SHUTDOWN: 'auth.errors.shutdown',
};

/** Whether the user declined to confirm who they are, which is no error. */
export function isPasskeyDismissed(err: unknown): boolean {
  return isReauthDeclined(err);
}

export function passkeyErrorMessage(err: unknown, fallbackKey: string): string {
  const { t } = i18n.global;
  const code = apiErrorCode(err);
  const key = code && MESSAGE_KEYS[code];
  return key ? t(key) : apiErrorMessage(err, t(fallbackKey));
}
