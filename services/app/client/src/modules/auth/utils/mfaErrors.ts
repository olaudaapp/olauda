import i18n from '@/i18n';
import { apiErrorMessage, isReauthDeclined } from '@/api/errors';

export type MfaResult = { ok: true } | { ok: false; error?: string };

/** A declined confirmation is the user's choice and shows no error. */
export function mfaFailure(err: unknown, fallbackKey: string): MfaResult {
  if (isReauthDeclined(err)) return { ok: false };
  return { ok: false, error: apiErrorMessage(err, i18n.global.t(fallbackKey)) };
}
