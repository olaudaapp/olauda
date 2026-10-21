import { describe, expect, it } from 'vitest';
import { attachmentQuotaViolation } from './attachmentQuota';

const quota = { perUploader: 8, total: 12 };

describe('attachmentQuotaViolation', () => {
  it('lets a selection through that fits both limits', () => {
    expect(attachmentQuotaViolation(quota, { own: 4, total: 4 }, 4)).toBeNull();
  });

  it('names the member’s own limit when that one leaves less room', () => {
    expect(attachmentQuotaViolation(quota, { own: 6, total: 6 }, 3)).toEqual({
      limit: 'perUploader',
      max: 8,
      remaining: 2,
    });
  });

  it('names the task’s limit when the others filled it', () => {
    expect(attachmentQuotaViolation(quota, { own: 0, total: 12 }, 1)).toEqual({
      limit: 'total',
      max: 12,
      remaining: 0,
    });
  });
});
