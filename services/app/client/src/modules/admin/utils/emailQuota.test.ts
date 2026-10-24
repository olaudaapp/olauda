import { describe, expect, it } from 'vitest';
import { daysUntilReset, emailQuotaShare } from './emailQuota';

const quota = (used: number, limit?: number | null, resetsAt = '') => ({
  used,
  limit,
  resetsAt,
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

describe('daysUntilReset', () => {
  const now = new Date(2026, 9, 18, 22, 30);
  const at = (day: number, hour: number) =>
    new Date(2026, 9, day, hour).toISOString();

  it('counts calendar days, whatever the time of day', () => {
    expect(daysUntilReset(quota(0, 100, at(19, 1)), now)).toBe(1);
    expect(daysUntilReset(quota(0, 100, at(31, 23)), now)).toBe(13);
  });

  it('is 0 on the day of the reset and after it', () => {
    expect(daysUntilReset(quota(0, 100, at(18, 23)), now)).toBe(0);
    expect(daysUntilReset(quota(0, 100, at(17, 0)), now)).toBe(0);
  });

  it('keeps whole days across a DST change', () => {
    expect(
      daysUntilReset(
        quota(0, 100, new Date(2026, 10, 1, 0).toISOString()),
        new Date(2026, 9, 24, 12),
      ),
    ).toBe(8);
  });
});
