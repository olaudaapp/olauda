import i18n from '@/i18n';
import {
  apiErrorCode,
  apiErrorMessage,
  isReauthDeclined,
  retryAfterMinutes,
} from '@/api/errors';

export type MfaResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error?: string; challengeExpired?: boolean };

function isMfaChallengeExpired(err: unknown): boolean {
  return apiErrorCode(err) === 'MFA_CHALLENGE_EXPIRED';
}

export function mfaErrorMessage(err: unknown, fallbackKey: string): string {
  const { t } = i18n.global;

  switch (apiErrorCode(err)) {
    case 'MFA_CHALLENGE_EXPIRED':
      return t('auth.errors.session_expired');
    case 'MFA_LOCKED':
      return t('auth.errors.two_factor_locked', retryAfterMinutes(err));
    case 'INVALID_SECOND_FACTOR':
      return t('auth.errors.code_invalid');
  }
  return apiErrorMessage(err, t(fallbackKey));
}

/** A declined confirmation is the user's choice and shows no error. */
export function mfaFailure(
  err: unknown,
  fallbackKey: string,
): MfaResult<never> {
  if (isReauthDeclined(err)) return { ok: false };
  return {
    ok: false,
    error: mfaErrorMessage(err, fallbackKey),
    challengeExpired: isMfaChallengeExpired(err),
  };
}
