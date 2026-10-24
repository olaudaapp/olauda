import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as SignInModule from './signIn';

let signIn: typeof SignInModule;
const assign = vi.fn();

beforeAll(async () => {
  vi.stubEnv('VITE_API_URL', 'http://api.test');
  signIn = await import('./signIn');
});

beforeEach(() => {
  assign.mockClear();
  const entries = new Map<string, string>();
  vi.stubGlobal('window', { location: { assign } });
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  });
});

describe('startSignIn', () => {
  it('leaves for the sign-in through the API', async () => {
    await signIn.startSignIn();
    expect(assign).toHaveBeenCalledWith(
      'http://api.test/auth/login?returnTo=%2F',
    );
  });

  it('never replaces a sign-out on its way to the authorization server', async () => {
    signIn.beginSignOut();
    await signIn.startSignIn();
    expect(assign).not.toHaveBeenCalled();

    signIn.endSignOut();
    await signIn.startSignIn();
    expect(assign).toHaveBeenCalledOnce();
  });
});
