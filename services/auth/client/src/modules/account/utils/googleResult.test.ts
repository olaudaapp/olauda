import { describe, expect, it } from 'vitest';
import { googleResult } from './googleResult';

describe('googleResult', () => {
  it('reads what Google brought back', () => {
    expect(googleResult({ google: 'linked' })).toEqual({ kind: 'linked' });
    expect(googleResult({ google: 'second-factor' })).toEqual({
      kind: 'second-factor',
    });
    expect(
      googleResult({ google: 'error', reason: 'google_account_taken' }),
    ).toEqual({ kind: 'error', reason: 'google_account_taken' });
  });

  it('takes anything unknown for a failure without a reason', () => {
    expect(googleResult({ google: 'other' })).toEqual({
      kind: 'error',
      reason: null,
    });
  });

  it('is empty without a round trip', () => {
    expect(googleResult({})).toBeNull();
    expect(googleResult({ google: ['linked'] })).toBeNull();
  });
});
