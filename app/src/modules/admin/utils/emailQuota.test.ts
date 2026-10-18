import { describe, expect, it } from 'vitest';
import { emailQuotaShare, isEmailQuotaRunningOut } from './emailQuota';

const quota = (used: number, limit?: number | null) => ({
  used,
  limit,
  resetsAt: '2026-11-01T00:00:00Z',
});

describe('emailQuotaShare', () => {
  it('is the used share of the limit, capped at the whole quota', () => {
    expect(emailQuotaShare(quota(250, 1000))).toBe(0.25);
    expect(emailQuotaShare(quota(1200, 1000))).toBe(1);
  });

  it('is null without a limit', () => {
    expect(emailQuotaShare(quota(250, null))).toBeNull();
    expect(emailQuotaShare(quota(250))).toBeNull();
  });
});

describe('isEmailQuotaRunningOut', () => {
  it('warns from the warning share on', () => {
    expect(isEmailQuotaRunningOut(quota(799, 1000))).toBe(false);
    expect(isEmailQuotaRunningOut(quota(800, 1000))).toBe(true);
  });

  it('never warns without a limit', () => {
    expect(isEmailQuotaRunningOut(quota(1_000_000, null))).toBe(false);
  });
});
