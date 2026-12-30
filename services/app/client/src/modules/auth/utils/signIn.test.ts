import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { consumeLoginReturn, saveLoginReturn } from './loginReturn';
import type * as SignInModule from './signIn';

let signIn: typeof SignInModule;
const assign = vi.fn();
const reload = vi.fn();
let page: EventTarget;

beforeAll(async () => {
  vi.stubEnv('VITE_API_URL', 'http://api.test');
  signIn = await import('./signIn');
});

beforeEach(() => {
  assign.mockClear();
  reload.mockClear();
  const entries = new Map<string, string>();
  page = Object.assign(new EventTarget(), { location: { assign, reload } });
  vi.stubGlobal('window', page);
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

  it('starts over for the same page when the visitor goes back', async () => {
    saveLoginReturn('/invite/abc');
    await signIn.startSignIn();

    const show = (persisted: boolean) =>
      page.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
    show(false);
    await Promise.resolve();
    expect(reload).not.toHaveBeenCalled();

    show(true);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(consumeLoginReturn()).toBe('/invite/abc');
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
