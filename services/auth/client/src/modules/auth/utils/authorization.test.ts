import { describe, expect, it } from 'vitest';
import { appSignInStart } from './authorization';

const AUTH_ORIGIN = 'https://auth.olauda.com';

describe('appSignInStart', () => {
  it('sends a sign-in to the app, which starts the request', () => {
    expect(appSignInStart(false, 'https://app.olauda.com', AUTH_ORIGIN)).toBe(
      'https://app.olauda.com/login',
    );
  });

  it('sends a sign-up to the app’s sign-up', () => {
    expect(appSignInStart(true, 'https://app.olauda.com/', AUTH_ORIGIN)).toBe(
      'https://app.olauda.com/register',
    );
  });

  it('stays when the app’s address is unknown, instead of looping', () => {
    expect(appSignInStart(false, '/', AUTH_ORIGIN)).toBeNull();
  });

  it('stays when the app’s address is this origin', () => {
    expect(appSignInStart(false, AUTH_ORIGIN, AUTH_ORIGIN)).toBeNull();
  });
});
