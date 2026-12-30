import { apiErrorCode } from '@/api/errors';
import type { ErrorCode } from '@/api/schema';

/** Why Resend's numbers are missing, where a developer can act on it. */
const RESEND_ERRORS: Partial<Record<ErrorCode, string>> = {
  RESEND_NOT_CONFIGURED: 'Resend isn’t set up. Set RESEND_API_KEY of the API.',
  RESEND_KEY_REJECTED:
    'Resend rejects the API key. RESEND_API_KEY needs full access, not just sending access.',
  RESEND_UNREACHABLE: 'The Resend API can’t be reached right now.',
};

export function resendErrorText(error: unknown): string {
  const code = apiErrorCode(error);
  return (code && RESEND_ERRORS[code]) || 'Couldn’t load the emails.';
}
