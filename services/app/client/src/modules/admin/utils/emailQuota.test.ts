import { describe, expect, it } from 'vitest';
import { isQuotaRunningOut, quotaShare } from './emailQuota';

describe('quotaShare', () => {
  it('is the used share of the limit, capped at the whole quota', () => {
    expect(quotaShare({ used: 250, limit: 1000 })).toBe(0.25);
    expect(quotaShare({ used: 1200, limit: 1000 })).toBe(1);
  });

  it('is null without a limit', () => {
    expect(quotaShare({ used: 250, limit: null })).toBeNull();
    expect(quotaShare({ used: 250 })).toBeNull();
  });
});

describe('isQuotaRunningOut', () => {
  it('never warns without a limit', () => {
    expect(isQuotaRunningOut(0.8)).toBe(true);
    expect(isQuotaRunningOut(0.79)).toBe(false);
    expect(isQuotaRunningOut(null)).toBe(false);
  });
});
