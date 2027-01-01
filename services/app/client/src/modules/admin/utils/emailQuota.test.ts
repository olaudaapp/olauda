import { describe, expect, it } from 'vitest';
import { quotaShare } from './emailQuota';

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
