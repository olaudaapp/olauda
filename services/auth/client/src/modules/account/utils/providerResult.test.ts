import { describe, expect, it } from 'vitest';
import { providerResult } from './providerResult';

describe('providerResult', () => {
  it('reads what the provider brought back', () => {
    expect(providerResult({ google: 'linked' })).toEqual({
      provider: 'google',
      kind: 'linked',
    });
    expect(providerResult({ apple: 'second-factor' })).toEqual({
      provider: 'apple',
      kind: 'second-factor',
    });
    expect(
      providerResult({ apple: 'error', reason: 'apple_account_taken' }),
    ).toEqual({
      provider: 'apple',
      kind: 'error',
      reason: 'apple_account_taken',
    });
  });

  it('takes anything unknown for a failure without a reason', () => {
    expect(providerResult({ google: 'other' })).toEqual({
      provider: 'google',
      kind: 'error',
      reason: null,
    });
  });

  it('is empty without a round trip', () => {
    expect(providerResult({})).toBeNull();
    expect(providerResult({ google: ['linked'] })).toBeNull();
    expect(providerResult({ microsoft: 'linked' })).toBeNull();
  });
});
