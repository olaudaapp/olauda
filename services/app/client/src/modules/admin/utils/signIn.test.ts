import { describe, expect, it } from 'vitest';
import { signInMethods, twoFactorState } from './signIn';

const signIn = {
  hasPassword: false,
  providers: [] as string[],
  passkeyCount: 0,
  mfaEnabled: false,
  recoveryCodesLeft: 0,
  assistantCount: 0,
};

describe('signInMethods', () => {
  it('lists every way into the account', () => {
    expect(
      signInMethods({
        ...signIn,
        hasPassword: true,
        providers: ['google', 'someone-new'],
        passkeyCount: 1,
      }),
    ).toBe('Password, Google, someone-new, 1 passkey');
  });

  it('says so when there is none', () => {
    expect(signInMethods(signIn)).toBe('None');
  });
});

describe('twoFactorState', () => {
  it('tells how many recovery codes are left', () => {
    expect(twoFactorState(signIn)).toBe('Off');
    expect(
      twoFactorState({ ...signIn, mfaEnabled: true, recoveryCodesLeft: 3 }),
    ).toBe('On, 3 recovery codes left');
  });
});
