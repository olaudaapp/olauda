import { beforeAll, describe, expect, it } from 'vitest';
import i18n, { initialLocaleReady } from '@/i18n';
import { ApiError, apiErrorMessage, isTransientFailure } from './errors';

const failure = (status: number, code?: string) =>
  new ApiError(status, { error: 'debug text', code });

describe('isTransientFailure', () => {
  it('retries what passes on its own', () => {
    expect(isTransientFailure(new TypeError('Failed to fetch'))).toBe(true);
    expect(isTransientFailure(new DOMException('', 'TimeoutError'))).toBe(true);
    expect(isTransientFailure(failure(502))).toBe(true);
    expect(isTransientFailure(failure(429, 'RATE_LIMITED'))).toBe(true);
  });

  it('does not retry server errors the API names', () => {
    expect(isTransientFailure(failure(503, 'SHUTDOWN'))).toBe(false);
    expect(isTransientFailure(failure(502, 'RESEND_NOT_CONFIGURED'))).toBe(
      false,
    );
  });

  it('does not retry refusals or aborts', () => {
    expect(isTransientFailure(failure(403, 'REAUTH_REQUIRED'))).toBe(false);
    expect(isTransientFailure(failure(404))).toBe(false);
    expect(isTransientFailure(new DOMException('', 'AbortError'))).toBe(false);
  });
});

describe('apiErrorMessage', () => {
  const { t } = i18n.global;
  // Without the messages, t() and the code under test would both return keys.
  beforeAll(() => initialLocaleReady);

  it('tells a full upload quota apart from a short rate limit', () => {
    expect(apiErrorMessage(failure(429, 'UPLOAD_QUOTA_EXCEEDED'), 'x')).toBe(
      t('common.errors.too_many_uploads'),
    );
    expect(apiErrorMessage(failure(429, 'RATE_LIMITED'), 'x')).toBe(
      t('common.errors.rate_limited'),
    );
  });

  it('falls back to what failed otherwise', () => {
    expect(apiErrorMessage(failure(500), 'fallback')).toBe('fallback');
  });
});
