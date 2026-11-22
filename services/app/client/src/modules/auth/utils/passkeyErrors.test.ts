import { beforeAll, describe, expect, it } from 'vitest';
import { ApiError } from '@/api/errors';
import i18n, { initialLocaleReady } from '@/i18n';
import { passkeyErrorMessage } from './passkeyErrors';

const FALLBACK = 'account.errors.remove_passkey';
const { t } = i18n.global;
// Without the messages, t() and the code under test would both return keys.
beforeAll(() => initialLocaleReady);

const apiError = (status: number, body: unknown) => new ApiError(status, body);

describe('passkeyErrorMessage', () => {
  it('explains a refusal the user can act on by its code', () => {
    const err = apiError(400, {
      error: 'At least one sign-in method must remain.',
      code: 'LAST_SIGN_IN_METHOD',
    });
    expect(passkeyErrorMessage(err, FALLBACK)).toBe(
      t('auth.errors.last_sign_in_method'),
    );
  });

  it('recognises the plain-text rate limit answer', () => {
    expect(
      passkeyErrorMessage(apiError(429, 'Too Many Requests'), FALLBACK),
    ).toBe(t('common.errors.rate_limited'));
  });

  it('falls back for anything else', () => {
    expect(passkeyErrorMessage(new Error('offline'), FALLBACK)).toBe(
      t(FALLBACK),
    );
  });
});
